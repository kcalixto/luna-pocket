package domain

// SplitInstallments divide o TOTAL de uma compra parcelada em n parcelas. Os
// centavos que sobram vão para a última (decisão D4 do handoff):
// R$ 100,00 em 3 = 33,33 + 33,33 + 33,34.
func SplitInstallments(total int64, n int) ([]int64, error) {
	if n < 1 {
		return nil, ErrInvalidInstallments
	}
	if total <= 0 {
		return nil, ErrInvalidAmount
	}
	base := total / int64(n)
	out := make([]int64, n)
	for i := range out {
		out[i] = base
	}
	out[n-1] = total - base*int64(n-1)
	return out, nil
}
