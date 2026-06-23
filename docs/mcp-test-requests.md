# MCP Test Requests

These examples assume the server is configured as `zenmoney` in your MCP client and the client passes `ZENMONEY_ACCESS_TOKEN` through `env`.

Run a build first:

```bash
npm run build
```

## Natural Language Requests

Use these in an MCP-capable chat client.

### Basic Health

```text
Use the zenmoney MCP server and show zenmoney_cache_status.
```

Expected: `initialized: true`, `lastSyncError: null`, and nonzero entity counts after startup sync.

```text
Read the resource zenmoney://status and summarize whether the ZenMoney cache is initialized.
```

### Resources

```text
Read zenmoney://accounts and show account titles, currencies, and balances.
```

```text
Read zenmoney://transactions and show the last 10 transactions in a compact table.
```

```text
Read zenmoney://tags and list top-level categories.
```

```text
Read zenmoney://merchants and show 20 merchants sorted alphabetically.
```

```text
Read zenmoney://budgets and summarize budgets for the current month.
```

### Tools

```text
Call zenmoney_sync with {"full": true}, then show the returned counts.
```

```text
Call zenmoney_list_transactions with {"dateFrom":"2026-06-01","dateTo":"2026-06-30","limit":20}.
```

```text
Call zenmoney_list_transactions with {"payee":"coffee","limit":10}.
```

```text
Call zenmoney_list_transactions with {"accountId":"ACCOUNT_ID_HERE","limit":20}.
```

```text
Call zenmoney_get_transaction with {"id":"TRANSACTION_ID_HERE"} and explain its fields.
```

```text
Call zenmoney_list_merchants with {"query":"market","limit":20}.
```

```text
Call zenmoney_list_budgets with {"month":"2026-06"}.
```

```text
Call zenmoney_get_budget_status with {"month":"2026-06","tagId":"tag-food"} and explain how much is left.
```

```text
Call zenmoney_get_budget_status with {"month":"2026-06","tagId":"tag-food","includeChildren":false} and compare it with the default child-category behavior.
```

```text
Call zenmoney_suggest_transaction with {"payee":"McDonalds"}.
```

## Russian User Requests

Use these as more natural user-facing prompts in a chat client that has the `zenmoney` MCP server enabled.

### Быстрая проверка

```text
Зенмани подключился? Можно уже смотреть данные?
```

```text
Обнови данные из ZenMoney и скажи, сколько там операций и счетов.
```

```text
Синхронизация живая или что-то отвалилось?
```

### Деньги за месяц

```text
Куда у меня ушли деньги в этом месяце?
```

```text
Покажи расходы за июнь по категориям, только без простыни.
```

```text
Что было самым дорогим за последний месяц?
```

```text
Сколько я потратил в этом месяце и на что в основном?
```

```text
Сравни этот месяц с прошлым: где стал тратить больше?
```

```text
Есть ощущение, что много потратил на еду. Проверь по операциям.
```

### Поиск и разбор операций

```text
Покажи последние операции, хочу быстро глянуть, что там было.
```

```text
Найди все покупки, где в названии есть coffee.
```

```text
Поищи траты по market за июнь.
```

```text
Покажи крупные списания, которые выглядят необычно.
```

```text
Найди повторяющиеся платежи, которые похожи на подписки.
```

```text
Разбери вот эту операцию TRANSACTION_ID_HERE: что это, какая категория и с какого счета.
```

### Категории и порядок

```text
Какие категории у меня вообще есть в ZenMoney?
```

```text
Есть операции без категории? Покажи несколько примеров.
```

```text
Где категории выглядят странно или не на месте?
```

```text
Посмотри траты на такси и скажи, все ли они нормально размечены.
```

```text
Найди операции, которые можно было бы объединить одним правилом категоризации.
```

### Бюджеты

```text
Что у меня с бюджетами на этот месяц?
```

```text
Где я уже близко к лимиту?
```

```text
Есть категории, где бюджет уже превышен?
```

```text
Покажи бюджеты за июнь и объясни человеческим языком, где проблема.
```

### Помощь с категоризацией

```text
Как ZenMoney предложит разметить McDonalds?
```

```text
Подбери категорию для Taxi на 1200.
```

```text
Проверь, как лучше категоризировать покупку в аптеке.
```

### Когда не хочется светить детали

```text
Дай только итоги по расходам за месяц, без списка операций.
```

```text
Сначала просто скажи, сколько операций нашлось, сами операции не показывай.
```

```text
Покажи общую картину по деньгам, но без конкретных получателей.
```

## Raw JSON-RPC Examples

These are useful for a low-level MCP stdio client or inspector. The server speaks JSON-RPC over stdio.

### Initialize

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-06-18",
    "capabilities": {},
    "clientInfo": {
      "name": "manual-mcp-test",
      "version": "0.1.0"
    }
  }
}
```

Then send:

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/initialized"
}
```

### List Tools

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/list",
  "params": {}
}
```

### Call Cache Status

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "zenmoney_cache_status",
    "arguments": {}
  }
}
```

### Full Sync

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "method": "tools/call",
  "params": {
    "name": "zenmoney_sync",
    "arguments": {
      "full": true
    }
  }
}
```

### List Transactions

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "method": "tools/call",
  "params": {
    "name": "zenmoney_list_transactions",
    "arguments": {
      "dateFrom": "2026-06-01",
      "dateTo": "2026-06-30",
      "limit": 20
    }
  }
}
```

### Read Status Resource

```json
{
  "jsonrpc": "2.0",
  "id": 6,
  "method": "resources/read",
  "params": {
    "uri": "zenmoney://status"
  }
}
```

### Read Transactions Resource

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "resources/read",
  "params": {
    "uri": "zenmoney://transactions"
  }
}
```

### Read One Transaction

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "method": "resources/read",
  "params": {
    "uri": "zenmoney://transactions/TRANSACTION_ID_HERE"
  }
}
```

## Sanity Checks

- `zenmoney_cache_status` should not return financial records, only sync metadata and counts.
- `zenmoney://transactions` should return at most `ZENMONEY_DEFAULT_RESULT_LIMIT` records.
- `zenmoney_list_transactions` should respect the requested `limit` but cap it at `ZENMONEY_MAX_RESULT_LIMIT`.
- If the token is missing or invalid, startup should still register tools and resources, while status reports a sanitized error.
