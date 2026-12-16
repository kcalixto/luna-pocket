package main

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestTableForOnlyDev(t *testing.T) {
	tests := []struct {
		stage   string
		want    string
		wantErr bool
	}{
		{"dev", "luna-tb-main-dev", false},
		{"prd", "", true},
		{"", "", true},
		{"dev2", "", true},
	}
	for _, tt := range tests {
		t.Run(tt.stage, func(t *testing.T) {
			got, err := tableFor(tt.stage)
			assert.Equal(t, tt.want, got)
			assert.Equal(t, tt.wantErr, err != nil)
		})
	}
}
