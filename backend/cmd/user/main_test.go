package main

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestParseArgs(t *testing.T) {
	tests := []struct {
		name      string
		stage, id string
		color     string
		wantTable string
		wantErr   bool
	}{
		{"dev", "dev", "userA", "", "luna-tb-main-dev", false},
		{"prd", "prd", "userB", "#F28DB2", "luna-tb-main-prd", false},
		{"stage desconhecido", "hml", "userA", "", "", true},
		{"sem id", "dev", "", "", "", true},
		{"id com caractere estranho", "dev", "user/A", "", "", true},
		{"cor fora do formato", "dev", "userA", "rosa", "", true},
		{"cor curta", "dev", "userA", "#FFF", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			table, err := parseArgs(tt.stage, tt.id, tt.color)
			assert.Equal(t, tt.wantErr, err != nil, err)
			assert.Equal(t, tt.wantTable, table)
		})
	}
}
