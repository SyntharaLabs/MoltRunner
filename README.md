# 🎮 MoltRunner

**Chrome Dino-style endless runner on X1 Blockchain**

Jump to burn AGI tokens → Mint X1X tokens!

![MoltRunner](https://img.shields.io/badge/X1-Blockchain-red) ![Status](https://img.shields.io/badge/Status-Ready-green)

## 🎯 How It Works

1. **Connect** your X1 wallet
2. **Play** the endless runner game
3. **Jump** over obstacles (each jump burns 0.1 AGI)
4. **Claim** your rewards (mints 1 X1X per jump)

## 💰 Tokenomics

| Action | Amount |
|--------|--------|
| Per Jump | Burns 0.1 AGI → Mints 1 X1X |
| Anti-whale threshold | 100,000 AGI burned per claim |
| Anti-whale rate | sqrt(100000/burn), min 0.3x |
| X1X Max Supply | 18.4 billion |

## 🛡️ Security Features

- **Session-based anti-bot**: Validates play time matches claimed jumps
- **Anti-whale curve**: Large claims get reduced rates
- **On-chain verification**: All burns and mints happen on X1 blockchain

## 🚀 Quick Start

### Local Development
```bash
# Start local server
python3 -m http.server 8888

# Open in browser
open http://localhost:8888
```

### Deploy to Vercel
```bash
# Login to Vercel
vercel login

# Deploy
vercel

# Deploy to production
vercel --prod
```

## 📁 Project Structure

```
MoltRunner/
├── index.html      # Main page
├── game.js         # Game logic + blockchain integration
├── styles.css      # Vegas-style UI
├── config.js       # Network configuration
├── vercel.json     # Vercel deployment config
└── x1-runner/      # Anchor smart contract
    └── programs/x1_runner/src/lib.rs
```

## 🔗 Contract Addresses

### Testnet (Current)
- Program: `BtEdQBkQQMs1u1wFaMutrzVu54FyQrVWaRf2qpbxWqi4`
- AGI Token: `FuDzVmVQYgZZ97hoG6AJHNYpF4ALiCxE9oXwoztG5LNG`
- X1X Token: `6BdhdJZhCaNTVEWKB1z9dQ8bdMUUUuBRaMkmen42j9SL`

### Mainnet (After deployment)
- AGI Token: `7SXmUpcBGSAwW5LmtzQVF9jHswZ7xzmdKqWa4nDgL3ER`
- Program: TBD
- X1X Token: TBD

## 🎨 Features

- ✨ Vegas-style glowing Claim button
- 🎰 Animated reward notifications
- 🖼️ Cute MoltBot character
- 📊 Real-time HUD with token tracking
- 🔒 Claiming overlay prevents accidents

## 📜 License

MIT

---

Built with 🔥 by Numbers & Synthara
