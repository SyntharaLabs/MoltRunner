# MoltRunner Mainnet Deployment Guide

## Prerequisites
- Solana CLI configured for X1 Mainnet
- Anchor CLI installed
- Wallet with XN (X1 native token) for deployment fees
- Access to X1 Mainnet RPC: `https://rpc.x1.xyz`

## Step 1: Deploy the Program to X1 Mainnet

```bash
cd x1-runner

# Switch to mainnet
solana config set --url https://rpc.x1.xyz

# Build the program
anchor build

# Deploy (this will give you a new program ID)
anchor deploy --provider.cluster https://rpc.x1.xyz

# Note the new program ID!
```

## Step 2: Create the X1X Token on Mainnet

```bash
# Create the X1X mint (9 decimals like AGI)
spl-token create-token --decimals 9

# Note the new X1X mint address!
```

## Step 3: Initialize the Game State

```bash
cd scripts

# Update init-state.js with:
# - New program ID
# - New X1X mint address  
# - Mainnet AGI mint: 7SXmUpcBGSAwW5LmtzQVF9jHswZ7xzmdKqWa4nDgL3ER
# - Mainnet RPC: https://rpc.x1.xyz

node init-state.js
# Note the State PDA address!
```

## Step 4: Transfer X1X Mint Authority to State PDA

```bash
# Update set-authority.js with new addresses
node set-authority.js
```

## Step 5: Update Frontend Config

Edit `config.js`:
```javascript
export const CONFIG = {
  rpcUrl: "https://rpc.x1.xyz",
  networkName: "X1 Mainnet",
  mode: "live",
  agiMint: "7SXmUpcBGSAwW5LmtzQVF9jHswZ7xzmdKqWa4nDgL3ER",  // Real AGI
  x1xMint: "YOUR_NEW_X1X_MINT",
  gameProgramId: "YOUR_NEW_PROGRAM_ID",
  burnPerJump: 0.1,
  mintPerJump: 1.0,
  curveStartAgi: 100000,
  minRateFloor: 0.3,
};
```

## Step 6: Deploy to Vercel

```bash
# Install Vercel CLI if needed
npm i -g vercel

# Login to Vercel
vercel login

# Deploy (from MoltRunner directory)
cd MoltRunner
vercel

# For production deployment with custom domain:
vercel --prod
```

## Vercel URLs
- Preview: `moltrunner-xxx.vercel.app` (auto-generated)
- Production: `moltrunner.vercel.app` (if available)
- Custom domain: Can add your own domain in Vercel dashboard

## Checklist
- [ ] Program deployed to mainnet
- [ ] X1X token created on mainnet
- [ ] State PDA initialized
- [ ] X1X mint authority transferred to State PDA
- [ ] config.js updated with mainnet addresses
- [ ] Tested one claim on mainnet
- [ ] Deployed to Vercel
- [ ] Custom domain configured (optional)

## Important Notes
- **MAINNET USES REAL TOKENS** - Test thoroughly on testnet first!
- The AGI token on mainnet is: `7SXmUpcBGSAwW5LmtzQVF9jHswZ7xzmdKqWa4nDgL3ER`
- Make sure your wallet has XN for gas fees
- The anti-whale curve only kicks in after 100,000 AGI burned per claim

## Contract Addresses (Fill in after deployment)
- Program ID: _______________
- X1X Mint: _______________
- State PDA: _______________
- AGI Mint: `7SXmUpcBGSAwW5LmtzQVF9jHswZ7xzmdKqWa4nDgL3ER` (existing)
