package auth

import (
	"context"
	"fmt"
	"strconv"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// DynamoAPI é o pedaço do cliente DynamoDB que o auth usa.
type DynamoAPI interface {
	GetItem(ctx context.Context, in *dynamodb.GetItemInput, opts ...func(*dynamodb.Options)) (*dynamodb.GetItemOutput, error)
	PutItem(ctx context.Context, in *dynamodb.PutItemInput, opts ...func(*dynamodb.Options)) (*dynamodb.PutItemOutput, error)
	UpdateItem(ctx context.Context, in *dynamodb.UpdateItemInput, opts ...func(*dynamodb.Options)) (*dynamodb.UpdateItemOutput, error)
	Query(ctx context.Context, in *dynamodb.QueryInput, opts ...func(*dynamodb.Options)) (*dynamodb.QueryOutput, error)
}

const (
	pkUser      = "USER"
	pkSession   = "SESSION"
	pkLoginFail = "LOGINFAIL"
)

// Session é uma sessão aberta. A chave é o sha256 do token: o token em si
// só existe no cookie.
type Session struct {
	TokenHash string
	UserID    string
	CreatedAt time.Time
	ExpiresAt time.Time
	Revoked   bool
}

// Store grava usuários, sessões e contadores de falha na tabela principal.
type Store struct {
	db    DynamoAPI
	table string
}

// NewStore cria o store do auth.
func NewStore(db DynamoAPI, table string) *Store { return &Store{db: db, table: table} }

type userItem struct {
	PK    string `dynamodbav:"pk"`
	SK    string `dynamodbav:"sk"`
	Name  string `dynamodbav:"name"`
	Color string `dynamodbav:"color"`
}

type sessionItem struct {
	PK        string `dynamodbav:"pk"`
	SK        string `dynamodbav:"sk"`
	UserID    string `dynamodbav:"user_id"`
	CreatedAt string `dynamodbav:"created_at"`
	ExpiresAt string `dynamodbav:"expires_at"`
	TTL       int64  `dynamodbav:"ttl"`
	Revoked   bool   `dynamodbav:"revoked,omitempty"`
}

// Users devolve os usuários.
func (s *Store) Users(ctx context.Context) ([]domain.User, error) {
	var out []domain.User
	in := &dynamodb.QueryInput{
		TableName:                 aws.String(s.table),
		KeyConditionExpression:    aws.String("pk = :pk"),
		ExpressionAttributeValues: map[string]types.AttributeValue{":pk": &types.AttributeValueMemberS{Value: pkUser}},
	}
	for {
		page, err := s.db.Query(ctx, in)
		if err != nil {
			return nil, fmt.Errorf("lendo usuários: %w", err)
		}
		for _, it := range page.Items {
			var u userItem
			if err := attributevalue.UnmarshalMap(it, &u); err != nil {
				return nil, fmt.Errorf("lendo usuário: %w", err)
			}
			out = append(out, domain.User{ID: u.SK, Name: u.Name, Color: u.Color})
		}
		if len(page.LastEvaluatedKey) == 0 {
			return out, nil
		}
		in.ExclusiveStartKey = page.LastEvaluatedKey
	}
}

// PutUser cria ou atualiza um usuário (o user_id não muda nunca).
func (s *Store) PutUser(ctx context.Context, u domain.User) error {
	item, err := attributevalue.MarshalMap(userItem{PK: pkUser, SK: u.ID, Name: u.Name, Color: u.Color})
	if err != nil {
		return fmt.Errorf("codificando usuário: %w", err)
	}
	if _, err := s.db.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(s.table), Item: item}); err != nil {
		return fmt.Errorf("gravando usuário: %w", err)
	}
	return nil
}

// CreateSession grava a sessão nova (nunca sobrescreve).
func (s *Store) CreateSession(ctx context.Context, sess Session) error {
	item, err := attributevalue.MarshalMap(sessionItem{
		PK: pkSession, SK: sess.TokenHash, UserID: sess.UserID,
		CreatedAt: sess.CreatedAt.UTC().Format(time.RFC3339), ExpiresAt: sess.ExpiresAt.UTC().Format(time.RFC3339),
		TTL: sess.ExpiresAt.Unix(), Revoked: sess.Revoked,
	})
	if err != nil {
		return fmt.Errorf("codificando sessão: %w", err)
	}
	_, err = s.db.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(s.table), Item: item, ConditionExpression: aws.String("attribute_not_exists(pk)"),
	})
	if err != nil {
		return fmt.Errorf("gravando sessão: %w", err)
	}
	return nil
}

// GetSession lê a sessão pelo hash do token.
func (s *Store) GetSession(ctx context.Context, tokenHash string) (Session, bool, error) {
	out, err := s.db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(s.table), Key: key(pkSession, tokenHash), ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return Session{}, false, fmt.Errorf("lendo sessão: %w", err)
	}
	if out.Item == nil {
		return Session{}, false, nil
	}
	var it sessionItem
	if err := attributevalue.UnmarshalMap(out.Item, &it); err != nil {
		return Session{}, false, fmt.Errorf("lendo sessão: %w", err)
	}
	created, err1 := time.Parse(time.RFC3339, it.CreatedAt)
	expires, err2 := time.Parse(time.RFC3339, it.ExpiresAt)
	if err1 != nil || err2 != nil {
		return Session{}, false, fmt.Errorf("sessão com data inválida: %s", tokenHash)
	}
	return Session{TokenHash: it.SK, UserID: it.UserID, CreatedAt: created, ExpiresAt: expires, Revoked: it.Revoked}, true, nil
}

// RevokeSession marca a sessão como encerrada (a Lambda não apaga itens).
func (s *Store) RevokeSession(ctx context.Context, tokenHash string) error {
	_, err := s.db.UpdateItem(ctx, &dynamodb.UpdateItemInput{
		TableName:                 aws.String(s.table),
		Key:                       key(pkSession, tokenHash),
		UpdateExpression:          aws.String("SET revoked = :t"),
		ConditionExpression:       aws.String("attribute_exists(pk)"),
		ExpressionAttributeValues: map[string]types.AttributeValue{":t": &types.AttributeValueMemberBOOL{Value: true}},
	})
	if err != nil {
		return fmt.Errorf("encerrando sessão: %w", err)
	}
	return nil
}

// Failures lê os contadores de senha errada (0 quando não existe).
func (s *Store) Failures(ctx context.Context, keys ...string) (map[string]int, error) {
	out := make(map[string]int, len(keys))
	for _, k := range keys {
		res, err := s.db.GetItem(ctx, &dynamodb.GetItemInput{
			TableName: aws.String(s.table), Key: key(pkLoginFail, k), ConsistentRead: aws.Bool(true),
		})
		if err != nil {
			return nil, fmt.Errorf("lendo tentativas: %w", err)
		}
		out[k] = 0
		if v, ok := res.Item["count"].(*types.AttributeValueMemberN); ok {
			c, err := strconv.Atoi(v.Value)
			if err != nil {
				return nil, fmt.Errorf("contador inválido: %w", err)
			}
			out[k] = c
		}
	}
	return out, nil
}

// AddFailures soma uma falha em cada contador; o TTL limpa depois de expires.
func (s *Store) AddFailures(ctx context.Context, expires time.Time, keys ...string) error {
	for _, k := range keys {
		_, err := s.db.UpdateItem(ctx, &dynamodb.UpdateItemInput{
			TableName:                aws.String(s.table),
			Key:                      key(pkLoginFail, k),
			UpdateExpression:         aws.String("ADD #c :one SET #ttl = if_not_exists(#ttl, :ttl)"),
			ExpressionAttributeNames: map[string]string{"#c": "count", "#ttl": "ttl"},
			ExpressionAttributeValues: map[string]types.AttributeValue{
				":one": &types.AttributeValueMemberN{Value: "1"},
				":ttl": &types.AttributeValueMemberN{Value: strconv.FormatInt(expires.Unix(), 10)},
			},
		})
		if err != nil {
			return fmt.Errorf("contando tentativa: %w", err)
		}
	}
	return nil
}

func key(pk, sk string) map[string]types.AttributeValue {
	return map[string]types.AttributeValue{
		"pk": &types.AttributeValueMemberS{Value: pk},
		"sk": &types.AttributeValueMemberS{Value: sk},
	}
}
