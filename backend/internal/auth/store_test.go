package auth_test

import (
	"context"
	"errors"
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

}

func TestStoreUpdateUser(t *testing.T) {
	db := &mockDB{}
	var in *dynamodb.UpdateItemInput
	db.On("UpdateItem", mock.Anything).Run(func(a mock.Arguments) { in = a.Get(0).(*dynamodb.UpdateItemInput) }).Return(&dynamodb.UpdateItemOutput{}, nil)
	require.NoError(t, auth.NewStore(db, table).UpdateUser(context.Background(), domain.User{ID: "userA", Name: "Lua", Color: "#5FD4C4"}))
	assert.Equal(t, table, aws.ToString(in.TableName))
	assert.Equal(t, "USER", in.Key["pk"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, "userA", in.Key["sk"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, "SET #n = :n, color = :c", aws.ToString(in.UpdateExpression))
	assert.Equal(t, map[string]string{"#n": "name"}, in.ExpressionAttributeNames)
	assert.Equal(t, "Lua", in.ExpressionAttributeValues[":n"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, "#5FD4C4", in.ExpressionAttributeValues[":c"].(*types.AttributeValueMemberS).Value)
	// nunca cria usuário: o user_id só nasce no seed-users.sh
	assert.Equal(t, "attribute_exists(pk)", aws.ToString(in.ConditionExpression))

	missing := &mockDB{}
	missing.On("UpdateItem", mock.Anything).Return(nil, &types.ConditionalCheckFailedException{})
	err := auth.NewStore(missing, table).UpdateUser(context.Background(), domain.User{ID: "x", Name: "X", Color: "#5FD4C4"})
	assert.ErrorIs(t, err, auth.ErrNoUser)

	boom := &mockDB{}
	boom.On("UpdateItem", mock.Anything).Return(nil, errors.New("boom"))
	err = auth.NewStore(boom, table).UpdateUser(context.Background(), domain.User{ID: "userA", Name: "X", Color: "#5FD4C4"})
	require.Error(t, err)
	assert.NotErrorIs(t, err, auth.ErrNoUser)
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

func TestSSMPasswordsCachesAndPaginates(t *testing.T) {
	m := &mockSSM{}
	path := "/luna/dev/password/"
	m.On("GetParametersByPath", mock.MatchedBy(func(in *ssm.GetParametersByPathInput) bool {
		return aws.ToString(in.Path) == path && aws.ToBool(in.WithDecryption) && in.NextToken == nil
	})).Return(&ssm.GetParametersByPathOutput{
		Parameters: []ssmtypes.Parameter{{Name: aws.String(path + "userA"), Value: aws.String("senha-a")}},
		NextToken:  aws.String("p2"),
	}, nil).Once()
	m.On("GetParametersByPath", mock.MatchedBy(func(in *ssm.GetParametersByPathInput) bool { return aws.ToString(in.NextToken) == "p2" })).
		Return(&ssm.GetParametersByPathOutput{Parameters: []ssmtypes.Parameter{{Name: aws.String(path + "userB"), Value: aws.String("senha-b")}}}, nil).Once()

	now := t0
	h := auth.NewSSMPasswords(m, "dev", func() time.Time { return now })
	got, err := h.Passwords(context.Background())
	require.NoError(t, err)
	assert.Equal(t, map[string]string{"userA": "senha-a", "userB": "senha-b"}, got)

	now = now.Add(4 * time.Minute) // dentro dos 5 minutos: do cache
	_, err = h.Passwords(context.Background())
	require.NoError(t, err)
	m.AssertExpectations(t)

	m.On("GetParametersByPath", mock.Anything).Return(&ssm.GetParametersByPathOutput{}, nil).Once()
	now = now.Add(2 * time.Minute) // venceu: relê
	got, err = h.Passwords(context.Background())
	require.NoError(t, err)
	assert.Empty(t, got)
}
