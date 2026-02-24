// MAINNET CONFIG - Copy this to config.js after mainnet deployment
export const CONFIG = {
  rpcUrl: "https://rpc.mainnet.x1.xyz",  // X1 Mainnet RPC
  networkName: "X1 Mainnet",
  mode: "live",
  
  // Real AGI token on X1 Mainnet
  agiMint: "7SXmUpcBGSAwW5LmtzQVF9jHswZ7xzmdKqWa4nDgL3ER",
  
  // TODO: Replace after deploying X1X token to mainnet
  x1xMint: "REPLACE_WITH_MAINNET_X1X_MINT",
  
  // TODO: Replace after deploying program to mainnet  
  gameProgramId: "REPLACE_WITH_MAINNET_PROGRAM_ID",
  
  // Game economics (same as testnet)
  burnPerJump: 0.1,      // 0.1 AGI burned per jump
  mintPerJump: 1.0,      // 1 X1X minted per jump
  curveStartAgi: 100000, // Anti-whale kicks in after 100k AGI burned
  minRateFloor: 0.3,     // Minimum 0.3x rate for whales
};
