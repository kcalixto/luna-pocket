# Comandos usados pelo CI (.github/workflows/deploy.yml) e à mão.
#   make test    go test -race ./...
#   make lint    golangci-lint (versão fixa, compilada com o Go local)
#   make build   bin/bootstrap.zip para a Lambda (linux/arm64)
#   make run     servidor HTTP local em :8080
SHELL       := /bin/bash
.SHELLFLAGS := -euo pipefail -c
.DEFAULT_GOAL := test

# Compilado do fonte com o Go local: binários prontos podem ter sido feitos
# com um Go mais velho e se recusar a analisar um módulo go 1.26.
GOLANGCI_LINT := go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0

.PHONY: test lint build run clean

test:
	go test -race ./...

lint:
	$(GOLANGCI_LINT) run ./...

# O runtime provided.al2023 executa um arquivo chamado bootstrap. lambda.norpc
# tira o servidor RPC legado do go1.x, que esse runtime não usa.
build:
	rm -rf bin && mkdir -p bin
	GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -tags lambda.norpc -trimpath -ldflags="-s -w" -o bin/bootstrap ./cmd/api
	cd bin && zip -q bootstrap.zip bootstrap

run:
	STAGE=local go run ./cmd/api

clean:
	rm -rf bin
