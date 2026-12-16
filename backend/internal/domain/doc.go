// Package domain guarda as regras do Luna como funções puras: entra dado, sai
// dado. Não importa AWS nem HTTP (CLAUDE.md, ADR 0004).
//
// O modelo é o do docs/produto/luna.md (ADR 0001): todo movimento de dinheiro
// é uma Transaction imutável, o estado de uma despesa é derivado das
// transações ativas, e lançamentos fixos são ocorrências fantasma geradas por
// um Recurring. Os números de referência vêm de docs/handoff/mock/seed.json e
// docs/handoff/reference/logica/dominio.test.mjs.
package domain
