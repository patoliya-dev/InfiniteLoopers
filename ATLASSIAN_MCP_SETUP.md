# Atlassian MCP Setup Guide

This project uses Atlassian MCP to integrate with Jira, Confluence, and other Atlassian products.

## Quick Setup

### 1. Create `.env` file from template
```bash
cp .env.example .env
```

### 2. Add your credentials to `.env`

Get your API token from: https://id.atlassian.com/manage-profile/security/api-tokens

```env
ATLASSIAN_API_TOKEN=your_api_token_here
ATLASSIAN_DOMAIN=your-domain.atlassian.net
ATLASSIAN_EMAIL=your-email@example.com
```

### 3. Load environment and run Claude Code
```bash
source .env
claude
```

## Configuration Files

- **`.env`** - Your personal credentials (Git ignored - never commit)
- **`.env.example`** - Template for setup (checked into Git)
- **`.claude/settings.json`** - MCP server configuration

## Verification

Test your connection:
```bash
source .env
curl -u "$ATLASSIAN_EMAIL:$ATLASSIAN_API_TOKEN" "https://$ATLASSIAN_DOMAIN/rest/api/3/myself"
```

You should see your user profile JSON if credentials are correct.

## Usage in Claude Code

Once configured, you can use Atlassian MCP to:
- Get Jira issues
- Create/update tickets
- Access Confluence pages
- And more!

## Troubleshooting

**Error: 401 Unauthorized**
- Check your API token is correct
- Verify email matches your Atlassian account
- Ensure token hasn't expired

**Error: Domain not found**
- Verify ATLASSIAN_DOMAIN format: `example.atlassian.net`
- Don't include `https://` prefix

**MCP not connecting**
- Run `source .env` to load variables
- Check `.claude/settings.json` has `enableAllProjectMcpServers: true`

## Security Notes

✅ Never commit `.env` file (it's in .gitignore)
✅ Use API tokens, not passwords
✅ Rotate API tokens periodically
✅ Keep email and domain confidential
