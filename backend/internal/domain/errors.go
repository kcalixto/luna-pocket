package domain

import "errors"

// Erros de regra. Os handlers da API traduzem cada um para uma resposta 4xx.
var (
	ErrInvalidAmount       = errors.New("valor deve ser de R$ 0,01 a R$ 10.000.000,00")
	ErrInvalidInstallments = errors.New("número de parcelas inválido")
	ErrNotPending          = errors.New("só despesa pendente pode ser separada")
	ErrNotReserved         = errors.New("separe antes de pagar")
	ErrNothingToUndo       = errors.New("nada a desfazer")
	ErrExceedsRemaining    = errors.New("valor maior que o que falta restituir")
	ErrSameCategory        = errors.New("escolha outra categoria")
	ErrInvalidFrequency    = errors.New("frequência inválida")
	ErrInvalidDate         = errors.New("data inválida")
	ErrInvalidName         = errors.New("nome deve ter de 1 a 60 caracteres")
	ErrInvalidDescription  = errors.New("descrição deve ter até 200 caracteres")
	ErrInvalidScope        = errors.New("escolha onde aplicar: só esta ou esta e as próximas")
	ErrDateOutsideMonth    = errors.New("em esta e as próximas, a data muda o dia, não o mês")
	ErrBelowRepaid         = errors.New("o valor não pode ficar abaixo do já devolvido")
	ErrExceedsLeftovers    = errors.New("valor acima das sobras de contas pagas")
	ErrNotRepayable        = errors.New("saque sem devolução não tem restituição")
	// ErrGhostNotMaterialized: a ocorrência fantasma precisa ser gravada
	// (Materialize) antes de receber uma transação.
	ErrGhostNotMaterialized = errors.New("ocorrência ainda não registrada")
	// ErrMissingRecurring: "esta e as próximas" numa fixa exige o modelo.
	ErrMissingRecurring = errors.New("modelo da recorrência não informado")
)
