package auth_test

import (
	"context"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/aws-sdk-go-v2/service/ssm"
	ssmtypes "github.com/aws/aws-sdk-go-v2/service/ssm/types"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

const table = "luna-tb-main-test"

func s(v string) *types.AttributeValueMemberS { return &types.AttributeValueMemberS{Value: v} }

var t0 = time.Date(2026, 12, 16, 15, 0, 0, 0, time.UTC)

func TestStoreUsers(t *testing.T) {
	db := &mockDB{}
	db.On("Query", mock.MatchedBy(func(in *dynamodb.QueryInput) bool {
		return in.ExpressionAttributeValues[":pk"].(*types.AttributeValueMemberS).Value == "USER"
	})).Return(&dynamodb.QueryOutput{Items: []map[string]types.AttributeValue{
		{"pk": s("USER"), "sk": s("userA"), "name": s("UserA"), "color": s("#8E7CFF")},
	}}, nil)
	got, err := auth.NewStore(db, table).Users(context.Background())
	require.NoError(t, err)
	assert.Equal(t, []domain.User{{ID: "userA", Name: "UserA", Color: "#8E7CFF"}}, got)

	put := &mockDB{}
	put.On("PutItem", mock.MatchedBy(func(in *dynamodb.PutItemInput) bool {
		return in.Item["pk"].(*types.AttributeValueMemberS).Value == "USER" && in.Item["sk"].(*types.AttributeValueMemberS).Value == "userB" &&
			in.Item["name"].(*types.AttributeValueMemberS).Value == "UserB"
	})).Return(&dynamodb.PutItemOutput{}, nil)
	require.NoError(t, auth.NewStore(put, table).PutUser(context.Background(), domain.User{ID: "userB", Name: "UserB", Color: "#F28DB2"}))
	put.AssertExpectations(t)
}

func TestStoreSessions(t *testing.T) {
	sess := auth.Session{TokenHash: "abc", UserID: "userA", CreatedAt: t0, ExpiresAt: t0.AddDate(1, 0, 0)}

	db := &mockDB{}
	var put *dynamodb.PutItemInput
	db.On("PutItem", mock.Anything).Run(func(a mock.Arguments) { put = a.Get(0).(*dynamodb.PutItemInput) }).Return(&dynamodb.PutItemOutput{}, nil)
	require.NoError(t, auth.NewStore(db, table).CreateSession(context.Background(), sess))
	assert.Equal(t, "attribute_not_exists(pk)", aws.ToString(put.ConditionExpression))
	assert.Equal(t, "SESSION", put.Item["pk"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, "abc", put.Item["sk"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, "1828969200", put.Item["ttl"].(*types.AttributeValueMemberN).Value) // expira em 16/12/2027
	_, hasRevoked := put.Item["revoked"]
	assert.False(t, hasRevoked)

	get := &mockDB{}
	get.On("GetItem", mock.MatchedBy(func(in *dynamodb.GetItemInput) bool {
		return in.Key["sk"].(*types.AttributeValueMemberS).Value == "abc" && aws.ToBool(in.ConsistentRead)
	})).Return(&dynamodb.GetItemOutput{Item: put.Item}, nil)
	got, ok, err := auth.NewStore(get, table).GetSession(context.Background(), "abc")
	require.NoError(t, err)
	assert.True(t, ok)
	assert.Equal(t, sess, got)

	none := &mockDB{}
	none.On("GetItem", mock.Anything).Return(&dynamodb.GetItemOutput{}, nil)
	_, ok, err = auth.NewStore(none, table).GetSession(context.Background(), "x")
	require.NoError(t, err)
	assert.False(t, ok)

	rev := &mockDB{}
	rev.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return in.Key["pk"].(*types.AttributeValueMemberS).Value == "SESSION" && in.Key["sk"].(*types.AttributeValueMemberS).Value == "abc" &&
			aws.ToString(in.UpdateExpression) == "SET revoked = :t" && aws.ToString(in.ConditionExpression) == "attribute_exists(pk)"
	})).Return(&dynamodb.UpdateItemOutput{}, nil)
	require.NoError(t, auth.NewStore(rev, table).RevokeSession(context.Background(), "abc"))
	rev.AssertExpectations(t)
}

func TestStoreReserveAttempt(t *testing.T) {
	db := &mockDB{}
	var keys []string
	db.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return in.Key["pk"].(*types.AttributeValueMemberS).Value == "LOGINFAIL" &&
			aws.ToString(in.UpdateExpression) == "ADD #c :one SET #ttl = if_not_exists(#ttl, :ttl)" &&
			aws.ToString(in.ConditionExpression) == "attribute_not_exists(#c) OR #c < :max" &&
			in.ExpressionAttributeValues[":ttl"].(*types.AttributeValueMemberN).Value == "1797433200"
	})).Run(func(a mock.Arguments) {
		in := a.Get(0).(*dynamodb.UpdateItemInput)
		keys = append(keys, in.Key["sk"].(*types.AttributeValueMemberS).Value+"<"+in.ExpressionAttributeValues[":max"].(*types.AttributeValueMemberN).Value)
	}).Return(&dynamodb.UpdateItemOutput{}, nil)
	ok, err := auth.NewStore(db, table).ReserveAttempt(context.Background(), t0,
		auth.Limit{Key: "all#7", Max: 100}, auth.Limit{Key: "ip#1.2.3.4#7", Max: 5})
	require.NoError(t, err)
	assert.True(t, ok)
	assert.Equal(t, []string{"all#7<100", "ip#1.2.3.4#7<5"}, keys)
}

// O global passou e o do IP estourou: devolve a vaga do global e recusa.
func TestStoreReserveAttemptRefundsWhenALaterLimitFails(t *testing.T) {
	db := &mockDB{}
	db.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return in.Key["sk"].(*types.AttributeValueMemberS).Value == "all#7" && in.ConditionExpression != nil
	})).Return(&dynamodb.UpdateItemOutput{}, nil).Once()
	db.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return in.Key["sk"].(*types.AttributeValueMemberS).Value == "ip#1.2.3.4#7"
	})).Return(nil, &types.ConditionalCheckFailedException{}).Once()
	db.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return in.Key["sk"].(*types.AttributeValueMemberS).Value == "all#7" && in.ConditionExpression == nil &&
			aws.ToString(in.UpdateExpression) == "ADD #c :minus" &&
			in.ExpressionAttributeValues[":minus"].(*types.AttributeValueMemberN).Value == "-1"
	})).Return(&dynamodb.UpdateItemOutput{}, nil).Once()

	ok, err := auth.NewStore(db, table).ReserveAttempt(context.Background(), t0,
		auth.Limit{Key: "all#7", Max: 100}, auth.Limit{Key: "ip#1.2.3.4#7", Max: 5})
	require.NoError(t, err)
	assert.False(t, ok)
	db.AssertExpectations(t)
}

func TestStoreReleaseAttempt(t *testing.T) {
	db := &mockDB{}
	db.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return aws.ToString(in.UpdateExpression) == "ADD #c :minus"
	})).Return(&dynamodb.UpdateItemOutput{}, nil).Twice()
	require.NoError(t, auth.NewStore(db, table).ReleaseAttempt(context.Background(), "all#7", "ip#1.2.3.4#7"))
	db.AssertExpectations(t)
}

// Trocar a senha derruba as sessões abertas daquele usuário.
func TestStoreRevokeUserSessions(t *testing.T) {
	db := &mockDB{}
	db.On("Query", mock.MatchedBy(func(in *dynamodb.QueryInput) bool {
		return in.ExpressionAttributeValues[":pk"].(*types.AttributeValueMemberS).Value == "SESSION" &&
			aws.ToString(in.FilterExpression) == "user_id = :u" &&
			in.ExpressionAttributeValues[":u"].(*types.AttributeValueMemberS).Value == "userA"
	})).Return(&dynamodb.QueryOutput{Items: []map[string]types.AttributeValue{
		{"pk": s("SESSION"), "sk": s("h1")}, {"pk": s("SESSION"), "sk": s("h2")},
	}}, nil)
	var revoked []string
	db.On("UpdateItem", mock.MatchedBy(func(in *dynamodb.UpdateItemInput) bool {
		return aws.ToString(in.UpdateExpression) == "SET revoked = :t"
	})).Run(func(a mock.Arguments) {
		revoked = append(revoked, a.Get(0).(*dynamodb.UpdateItemInput).Key["sk"].(*types.AttributeValueMemberS).Value)
	}).Return(&dynamodb.UpdateItemOutput{}, nil)

	n, err := auth.NewStore(db, table).RevokeUserSessions(context.Background(), "userA")
	require.NoError(t, err)
	assert.Equal(t, 2, n)
	assert.Equal(t, []string{"h1", "h2"}, revoked)
}

func TestSSMHashesCachesAndPaginates(t *testing.T) {
	m := &mockSSM{}
	path := "/luna/dev/password-hash/"
	m.On("GetParametersByPath", mock.MatchedBy(func(in *ssm.GetParametersByPathInput) bool {
		return aws.ToString(in.Path) == path && aws.ToBool(in.WithDecryption) && in.NextToken == nil
	})).Return(&ssm.GetParametersByPathOutput{
		Parameters: []ssmtypes.Parameter{{Name: aws.String(path + "userA"), Value: aws.String("hA")}},
		NextToken:  aws.String("p2"),
	}, nil).Once()
	m.On("GetParametersByPath", mock.MatchedBy(func(in *ssm.GetParametersByPathInput) bool { return aws.ToString(in.NextToken) == "p2" })).
		Return(&ssm.GetParametersByPathOutput{Parameters: []ssmtypes.Parameter{{Name: aws.String(path + "userB"), Value: aws.String("hB")}}}, nil).Once()

	now := t0
	h := auth.NewSSMHashes(m, "dev", func() time.Time { return now })
	got, err := h.Hashes(context.Background())
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"userA": "hA", "userB": "hB"}, got)

	now = now.Add(4 * time.Minute) // dentro dos 5 minutos: do cache
	_, err = h.Hashes(context.Background())
	require.NoError(t, err)
	m.AssertExpectations(t)

	m.On("GetParametersByPath", mock.Anything).Return(&ssm.GetParametersByPathOutput{}, nil).Once()
	now = now.Add(2 * time.Minute) // venceu: relê
	got, err = h.Hashes(context.Background())
	require.NoError(t, err)
	assert.Empty(t, got)
}

func TestSSMHashesPut(t *testing.T) {
	m := &mockSSM{}
	m.On("PutParameter", mock.MatchedBy(func(in *ssm.PutParameterInput) bool {
		return aws.ToString(in.Name) == "/luna/prd/password-hash/userA" && aws.ToString(in.Value) == "$argon2id$..." &&
			in.Type == ssmtypes.ParameterTypeSecureString && aws.ToBool(in.Overwrite)
	})).Return(&ssm.PutParameterOutput{}, nil)
	require.NoError(t, auth.NewSSMHashes(m, "prd", time.Now).Put(context.Background(), "userA", "$argon2id$..."))
	m.AssertExpectations(t)
}
