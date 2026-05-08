SHELL := /bin/sh
.PHONY: install dev start build-marketing init-db docker-build docker-up docker-down docker-logs vapid

install:
	cd server && npm install

dev:
	cd server && npm run dev

start:
	cd server && npm start

build-marketing:
	node scripts/build-marketing.js

init-db:
	cd server && npm run init-db

docker-build:
	docker compose build

docker-up:
	docker compose up -d

docker-down:
	docker compose down

docker-logs:
	docker compose logs -f rustbuddy

vapid:
	@npx --yes web-push generate-vapid-keys --json
