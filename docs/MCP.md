# Twiggy Genie — Remote MCP Client Guide

Endpoint: `POST http://localhost:8080/mcp` (Streamable HTTP JSON-RPC 2.0, per-user Bearer token).

## 1. Mint a Test Bearer Token
```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}' \
  | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).token))")
```

## 2. MCP Inspector
```bash
npx @modelcontextprotocol/inspector --cli http://localhost:8080/mcp \
  --transport http --method tools/list \
  --header "Authorization: Bearer $TOKEN"
```

## 3. Cursor / Claude Desktop Config
Add to `.cursor/mcp.json` or `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:8080/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_TOKEN_FROM_EVAL_TOKEN"
      }
    }
  }
}
```

## 4. Exposed Tools (8)
- `search_restaurants`
- `get_menu`
- `add_to_cart`
- `view_cart`
- `preview_order`
- `place_order`
- `track_order`
- `cancel_order`
