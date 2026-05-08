'use strict';

const EventEmitter = require('events');
const RustPlus = require('@liamcottle/rustplus.js');
const config = require('../config');

/**
 * RustClient wraps the rustplus.js library for a single server.
 * Adds:
 *  - reconnect with backoff
 *  - heartbeat/health check
 *  - promise wrappers
 *  - structured event emission
 */
class RustClient extends EventEmitter {
  constructor({ id, ip, port, playerId, playerToken, useFacepunchProxy = false }) {
    super();
    this.id = id;
    this.ip = ip;
    this.port = port;
    this.playerId = playerId;
    this.playerToken = playerToken;
    this.useFacepunchProxy = !!useFacepunchProxy;
    this.rp = null;
    this.connected = false;
    this.connecting = false;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.attempt = 0;
    this.lastError = null;
    this.shouldRun = false;
  }

  start() {
    this.shouldRun = true;
    this._connect();
  }

  stop() {
    this.shouldRun = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    if (this.rp) {
      try { this.rp.disconnect(); } catch (_) { /* noop */ }
      try { this.rp.removeAllListeners(); } catch (_) { /* noop */ }
    }
    this.rp = null;
    this.connected = false;
    this.connecting = false;
  }

  _connect() {
    if (this.connecting || this.connected) return;
    this.connecting = true;
    this.attempt += 1;
    this.emit('status', { state: 'connecting', attempt: this.attempt });

    this.rp = new RustPlus(this.ip, this.port, this.playerId, this.playerToken, this.useFacepunchProxy);

    this.rp.on('connecting', () => this.emit('status', { state: 'connecting' }));
    this.rp.on('connected', () => {
      this.connected = true;
      this.connecting = false;
      this.attempt = 0;
      this.lastError = null;
      this.emit('status', { state: 'connected' });
      this._startHeartbeat();
    });
    this.rp.on('disconnected', () => {
      this.connected = false;
      this.connecting = false;
      this.emit('status', { state: 'disconnected' });
      this._scheduleReconnect();
    });
    this.rp.on('error', (err) => {
      this.lastError = (err && err.message) || String(err);
      this.emit('status', { state: 'error', error: this.lastError });
      this.connected = false;
      this.connecting = false;
      this._scheduleReconnect();
    });
    this.rp.on('message', (msg) => {
      this._handleMessage(msg);
    });

    try {
      this.rp.connect();
    } catch (err) {
      this.connecting = false;
      this.lastError = err.message || String(err);
      this.emit('status', { state: 'error', error: this.lastError });
      this._scheduleReconnect();
    }
  }

  _scheduleReconnect() {
    if (!this.shouldRun) return;
    if (this.reconnectTimer) return;
    if (this.heartbeatTimer) { clearInterval(this.heartbeatTimer); this.heartbeatTimer = null; }
    const base = config.rust.reconnectIntervalMs;
    const jitter = Math.floor(Math.random() * 5000);
    const delay = Math.min(base * Math.pow(1.5, Math.min(this.attempt, 8)), 5 * 60 * 1000) + jitter;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this._connect();
    }, delay);
  }

  _startHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(async () => {
      try {
        await this.getInfo();
      } catch (_) {
        // failed heartbeat will likely disconnect
      }
    }, config.rust.heartbeatIntervalMs);
  }

  _handleMessage(msg) {
    if (!msg) return;
    if (msg.broadcast) {
      const b = msg.broadcast;
      if (b.entityChanged) {
        this.emit('entityChanged', {
          entityId: String(b.entityChanged.entityId),
          payload: b.entityChanged.payload,
        });
      }
      if (b.teamChanged) {
        this.emit('teamChanged', b.teamChanged);
      }
      if (b.teamMessage) {
        this.emit('teamMessage', b.teamMessage.message || b.teamMessage);
      }
    }
    this.emit('message', msg);
  }

  // Promise wrappers around rustplus.js
  _async(method, ...args) {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.rp) return reject(new Error('not_connected'));
      try {
        this.rp[method](...args, (response) => {
          if (response && response.response && response.response.error) {
            reject(new Error(response.response.error.error || 'rust_error'));
            return true;
          }
          resolve(response && response.response ? response.response : response);
          return true;
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  getInfo() { return this._async('getInfo'); }
  getTime() { return this._async('getTime'); }
  getMap() { return this._async('getMap'); }
  getMapMarkers() { return this._async('getMapMarkers'); }
  getTeamInfo() { return this._async('getTeamInfo'); }
  getTeamChat() { return this._async('getTeamChat'); }
  getEntityInfo(entityId) { return this._async('getEntityInfo', entityId); }
  setEntityValue(entityId, value) { return this._async('setEntityValue', entityId, value); }
  turnSmartSwitchOn(entityId) { return this._async('turnSmartSwitchOn', entityId); }
  turnSmartSwitchOff(entityId) { return this._async('turnSmartSwitchOff', entityId); }
  sendTeamMessage(message) {
    return new Promise((resolve, reject) => {
      if (!this.connected || !this.rp) return reject(new Error('not_connected'));
      try {
        this.rp.sendTeamMessage(message, (resp) => { resolve(resp); return true; });
      } catch (err) { reject(err); }
    });
  }

  status() {
    return {
      id: this.id,
      connected: this.connected,
      connecting: this.connecting,
      lastError: this.lastError,
    };
  }
}

module.exports = RustClient;
