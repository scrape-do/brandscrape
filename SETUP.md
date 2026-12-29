# Set up brandscrape: instructions for an AI agent

Someone gave you this file so that you install brandscrape for them, or run it for them. brandscrape turns a website
into its brand guide: `DESIGN.md`, design tokens, CSS and a visual guide. Work through the steps in order. Every
command here is safe to run twice.

## 1. Ask first

Ask these questions together, then wait for the answers:

1. **Which websites?** One URL for each site.
2. **Do you have a Scrape.do token?** brandscrape needs one: the browser that measures the page runs at Scrape.do. A
   free one is at https://dashboard.scrape.do/signup (1,000 credits a month, no card). A site costs 5 credits, and
   up to 25 on sites that block bots.
3. **Run it once, or use it from code?** For code, it goes into their project; to run it, nothing is installed.

Never ask for the token itself in the chat. Step 4 shows how they enter it.

## 2. Check the computer

| Needed | Check |
|---|---|
| Node.js 20.3 or newer | `node --version` |
| npm | `npm --version` |
| git (npm uses it to install from GitHub) | `git --version` |

No Node.js? Point them to https://nodejs.org (the LTS version) and wait until `node --version` works.

## 3. Install

To run it once: nothing to install, `npx` fetches it in step 5.

To use it from code, in their project folder:

```bash
npm i github:scrape-do/brandscrape
```

## 4. Connect Scrape.do

Ask them to store the token in their own terminal, so it never appears in the chat:

| System | Command for them to run |
|---|---|
| macOS, Linux | add `export SCRAPEDO_TOKEN=their_token` to `~/.zshrc` or `~/.bashrc` |
| Windows | `setx SCRAPEDO_TOKEN "their_token"` in PowerShell |

A new terminal sees it; you may need to restart your shell or yourself. Check without showing the value:

```bash
node -e "console.log(process.env.SCRAPEDO_TOKEN || process.env.SCRAPE_DO_TOKEN ? 'token set' : 'no token')"
```

## 5. Run it

```bash
npx -y github:scrape-do/brandscrape https://www.dropbox.com
```

In a project where it is installed: `npx brandscrape https://www.dropbox.com`. A site takes 10 to 40 seconds. The
summary ends with `written brandscrape/<domain>`, the folder with the files.

## 6. Check the result

The folder holds `DESIGN.md`, `tokens.json`, `brand.css`, `guide.html`, `brand.json` and the logo. If the summary
has `warning` lines, read what they mean in
https://github.com/scrape-do/brandscrape/blob/main/docs/troubleshooting.md#warnings and pass that on.

## 7. Tell them

Say in a few lines where the files are, that `guide.html` shows the result in a browser, and that `DESIGN.md` is the
file for a coding agent. Hand an agent the whole folder: `DESIGN.md` refers to `logo.svg` and `assets/` next to it.
Mention the credits the run used (the `source` line).

## If something goes wrong

| What you see | What to do |
|---|---|
| `TOKEN_MISSING` | the token is not in this shell's environment: step 4, then a new shell |
| `AUTH_FAILED` | a wrong token, or no credits left |
| `spawn git ENOENT`, or git errors while installing | install git, then run the command again |
| `DOMAIN_REFUSED` | Scrape.do does not open this site; nothing to fix on their side |
| anything else | look up the error code in https://github.com/scrape-do/brandscrape/blob/main/docs/troubleshooting.md |
