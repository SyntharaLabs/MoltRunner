use anchor_lang::prelude::*;
use anchor_spl::token::{Burn, Mint, MintTo, Token, TokenAccount};

declare_id!("BtEdQBkQQMs1u1wFaMutrzVu54FyQrVWaRf2qpbxWqi4");

/// Minimum slots between jumps (~0.4s at 400ms slots on X1)
/// This prevents claiming 1000 jumps in 1 second
const MIN_SLOTS_PER_JUMP: u64 = 1;

/// Maximum jumps claimable in a single transaction (sanity cap)
const MAX_JUMPS_PER_CLAIM: u64 = 2000;

/// Cooldown slots before a new session can start after claiming (~30 seconds)
const SESSION_COOLDOWN_SLOTS: u64 = 75;

#[program]
pub mod x1_runner {
    use super::*;

    /// Initialize the global game state (called once by deployer)
    pub fn initialize(
        ctx: Context<Initialize>,
        burn_per_jump: u64,
        mint_per_jump: u64,
        max_supply: u64,
        curve_start_burn: u64,
        min_rate_scaled: u64,
    ) -> Result<()> {
        let state = &mut ctx.accounts.state;
        state.authority = ctx.accounts.authority.key();
        state.agi_mint = ctx.accounts.agi_mint.key();
        state.x1x_mint = ctx.accounts.x1x_mint.key();
        state.burn_per_jump = burn_per_jump;
        state.mint_per_jump = mint_per_jump;
        state.max_supply = max_supply;
        state.curve_start_burn = curve_start_burn;
        state.min_rate_scaled = min_rate_scaled;
        state.total_burned = 0;
        state.total_minted = 0;
        state.bump = ctx.bumps.state;
        Ok(())
    }

    /// Start a new game session (must be called before playing)
    /// Creates or resets the player's session account
    pub fn start_session(ctx: Context<StartSession>) -> Result<()> {
        let session = &mut ctx.accounts.session;
        let clock = Clock::get()?;
        
        // If session exists and was recently claimed, enforce cooldown
        if session.start_slot > 0 && session.claimed {
            let slots_since_claim = clock.slot.saturating_sub(session.last_claim_slot);
            require!(
                slots_since_claim >= SESSION_COOLDOWN_SLOTS,
                RunnerError::SessionCooldown
            );
        }
        
        session.player = ctx.accounts.player.key();
        session.start_slot = clock.slot;
        session.claimed = false;
        // preserve last_claim_slot history
        session.bump = ctx.bumps.session;
        
        Ok(())
    }

    /// Claim rewards after game over
    /// Validates that enough time passed for the claimed jumps
    pub fn claim(ctx: Context<Claim>, jumps: u64) -> Result<()> {
        require!(jumps > 0, RunnerError::InvalidJumps);
        require!(jumps <= MAX_JUMPS_PER_CLAIM, RunnerError::TooManyJumps);

        let clock = Clock::get()?;
        
        // Session validation
        let session = &ctx.accounts.session;
        require!(session.start_slot > 0, RunnerError::NoActiveSession);
        require!(!session.claimed, RunnerError::SessionAlreadyClaimed);
        
        // Verify enough time passed for the claimed jumps
        let elapsed_slots = clock.slot.saturating_sub(session.start_slot);
        let min_required_slots = jumps.checked_mul(MIN_SLOTS_PER_JUMP)
            .ok_or(RunnerError::MathOverflow)?;
        require!(
            elapsed_slots >= min_required_slots,
            RunnerError::InsufficientPlayTime
        );

        // Read state values we need
        let state = &ctx.accounts.state;
        let burn_per_jump = state.burn_per_jump;
        let mint_per_jump = state.mint_per_jump;
        let max_supply = state.max_supply;
        let curve_start_burn = state.curve_start_burn;
        let min_rate_scaled = state.min_rate_scaled;
        let state_bump = state.bump;
        let agi_mint_key = state.agi_mint;
        let x1x_mint_key = state.x1x_mint;
        
        let burn_amount = burn_per_jump
            .checked_mul(jumps)
            .ok_or(RunnerError::MathOverflow)?;
        let base_mint = mint_per_jump
            .checked_mul(jumps)
            .ok_or(RunnerError::MathOverflow)?;

        let mint_amount = calculate_mint_amount(base_mint, burn_amount, curve_start_burn, min_rate_scaled)?;

        // Burn AGI from player
        let burn_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.agi_mint.to_account_info(),
                from: ctx.accounts.agi_from.to_account_info(),
                authority: ctx.accounts.player.to_account_info(),
            },
        );
        anchor_spl::token::burn(burn_ctx, burn_amount)?;

        // Enforce max supply before mint
        let current_supply = ctx.accounts.x1x_mint.supply;
        let new_supply = current_supply
            .checked_add(mint_amount)
            .ok_or(RunnerError::MathOverflow)?;
        require!(new_supply <= max_supply, RunnerError::MaxSupplyExceeded);

        // Mint X1X to player (mint authority = state PDA)
        let seeds = &[b"state", agi_mint_key.as_ref(), x1x_mint_key.as_ref(), &[state_bump]];
        let signer = &[&seeds[..]];
        let mint_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.x1x_mint.to_account_info(),
                to: ctx.accounts.x1x_to.to_account_info(),
                authority: ctx.accounts.state.to_account_info(),
            },
            signer,
        );
        anchor_spl::token::mint_to(mint_ctx, mint_amount)?;

        // Update session state
        let session = &mut ctx.accounts.session;
        session.claimed = true;
        session.last_claim_slot = clock.slot;
        
        // Update global stats
        let state = &mut ctx.accounts.state;
        state.total_burned = state.total_burned.saturating_add(burn_amount);
        state.total_minted = state.total_minted.saturating_add(mint_amount);

        Ok(())
    }

    /// Claim rewards for MoltRunner Reloaded (wave-based)
    /// Wave N: burns N*10 AGI (N*10*10^9 lamports), mints N*100 X1X (N*100*10^9 lamports)
    /// Session stays active after claim — no cooldown between waves.
    /// Only start_session once per game, claim_wave for each wave completed.
    pub fn claim_wave(ctx: Context<Claim>, wave: u64) -> Result<()> {
        require!(wave > 0 && wave <= 100, RunnerError::InvalidJumps);

        let clock = Clock::get()?;

        // Session validation
        let session = &ctx.accounts.session;
        require!(session.start_slot > 0, RunnerError::NoActiveSession);
        require!(!session.claimed, RunnerError::SessionAlreadyClaimed);

        // Anti-bot: minimum play time scales with wave
        // Wave 1 = 15 slots (~6s), Wave 2 = 20, Wave 3 = 25... 
        // Real gameplay takes longer, bots can't bypass time
        let min_slots = 10_u64.saturating_add(wave.saturating_mul(5));
        let elapsed_slots = clock.slot.saturating_sub(session.start_slot);
        require!(elapsed_slots >= min_slots, RunnerError::InsufficientPlayTime);

        // Wave N: burn N * 10 AGI, mint N * 100 X1X (9 decimals)
        let burn_amount = wave
            .checked_mul(10_000_000_000) // N * 10 * 10^9
            .ok_or(RunnerError::MathOverflow)?;
        let mint_amount = wave
            .checked_mul(100_000_000_000) // N * 100 * 10^9
            .ok_or(RunnerError::MathOverflow)?;

        // Read state
        let state = &ctx.accounts.state;
        let max_supply = state.max_supply;
        let state_bump = state.bump;
        let agi_mint_key = state.agi_mint;
        let x1x_mint_key = state.x1x_mint;

        // Burn AGI from player
        let burn_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.agi_mint.to_account_info(),
                from: ctx.accounts.agi_from.to_account_info(),
                authority: ctx.accounts.player.to_account_info(),
            },
        );
        anchor_spl::token::burn(burn_ctx, burn_amount)?;

        // Enforce max supply
        let current_supply = ctx.accounts.x1x_mint.supply;
        let new_supply = current_supply
            .checked_add(mint_amount)
            .ok_or(RunnerError::MathOverflow)?;
        require!(new_supply <= max_supply, RunnerError::MaxSupplyExceeded);

        // Mint X1X to player
        let seeds = &[b"state", agi_mint_key.as_ref(), x1x_mint_key.as_ref(), &[state_bump]];
        let signer = &[&seeds[..]];
        let mint_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.x1x_mint.to_account_info(),
                to: ctx.accounts.x1x_to.to_account_info(),
                authority: ctx.accounts.state.to_account_info(),
            },
            signer,
        );
        anchor_spl::token::mint_to(mint_ctx, mint_amount)?;

        // Reset session for next wave — DON'T mark claimed, just reset start_slot
        // This allows chaining waves without cooldown or new start_session
        let session = &mut ctx.accounts.session;
        session.start_slot = clock.slot;
        session.last_claim_slot = clock.slot;
        // session.claimed stays false — ready for next wave

        // Update global stats
        let state = &mut ctx.accounts.state;
        state.total_burned = state.total_burned.saturating_add(burn_amount);
        state.total_minted = state.total_minted.saturating_add(mint_amount);

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(burn_per_jump: u64, mint_per_jump: u64)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + GameState::SIZE,
        seeds = [b"state", agi_mint.key().as_ref(), x1x_mint.key().as_ref()],
        bump
    )]
    pub state: Account<'info, GameState>,

    #[account(mut)]
    pub authority: Signer<'info>,

    pub agi_mint: Account<'info, Mint>,
    #[account(mut)]
    pub x1x_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct StartSession<'info> {
    #[account(
        seeds = [b"state", state.agi_mint.as_ref(), state.x1x_mint.as_ref()],
        bump = state.bump
    )]
    pub state: Account<'info, GameState>,

    #[account(
        init_if_needed,
        payer = player,
        space = 8 + PlayerSession::SIZE,
        seeds = [b"session", state.key().as_ref(), player.key().as_ref()],
        bump
    )]
    pub session: Account<'info, PlayerSession>,

    #[account(mut)]
    pub player: Signer<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(
        mut,
        seeds = [b"state", agi_mint.key().as_ref(), x1x_mint.key().as_ref()],
        bump = state.bump
    )]
    pub state: Account<'info, GameState>,

    #[account(
        mut,
        seeds = [b"session", state.key().as_ref(), player.key().as_ref()],
        bump = session.bump,
        constraint = session.player == player.key() @ RunnerError::InvalidSession
    )]
    pub session: Account<'info, PlayerSession>,

    #[account(mut)]
    pub player: Signer<'info>,

    #[account(mut, constraint = agi_mint.key() == state.agi_mint)]
    pub agi_mint: Account<'info, Mint>,
    #[account(
        mut,
        constraint = agi_from.owner == player.key(),
        constraint = agi_from.mint == agi_mint.key()
    )]
    pub agi_from: Account<'info, TokenAccount>,

    #[account(mut, constraint = x1x_mint.key() == state.x1x_mint)]
    pub x1x_mint: Account<'info, Mint>,
    #[account(
        mut,
        constraint = x1x_to.owner == player.key(),
        constraint = x1x_to.mint == x1x_mint.key(),
    )]
    pub x1x_to: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(Default)]
pub struct GameState {
    pub authority: Pubkey,
    pub agi_mint: Pubkey,
    pub x1x_mint: Pubkey,
    pub burn_per_jump: u64,
    pub mint_per_jump: u64,
    pub max_supply: u64,
    pub curve_start_burn: u64,
    pub min_rate_scaled: u64,
    pub total_burned: u64,
    pub total_minted: u64,
    pub bump: u8,
}

impl GameState {
    // 32*3 + 8*7 + 1 = 96 + 56 + 1 = 153
    pub const SIZE: usize = 32 + 32 + 32 + 8 + 8 + 8 + 8 + 8 + 8 + 8 + 1;
}

#[account]
#[derive(Default)]
pub struct PlayerSession {
    pub player: Pubkey,
    pub start_slot: u64,
    pub last_claim_slot: u64,
    pub claimed: bool,
    pub bump: u8,
}

impl PlayerSession {
    // 32 + 8 + 8 + 1 + 1 = 50
    pub const SIZE: usize = 32 + 8 + 8 + 1 + 1;
}

#[error_code]
pub enum RunnerError {
    #[msg("Invalid jumps")]
    InvalidJumps,
    #[msg("Too many jumps in single claim")]
    TooManyJumps,
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Max supply exceeded")]
    MaxSupplyExceeded,
    #[msg("Invalid curve params")]
    InvalidCurveParams,
    #[msg("No active session - call start_session first")]
    NoActiveSession,
    #[msg("Session already claimed - start a new session")]
    SessionAlreadyClaimed,
    #[msg("Invalid session")]
    InvalidSession,
    #[msg("Not enough play time for claimed jumps")]
    InsufficientPlayTime,
    #[msg("Session cooldown active - wait before starting new session")]
    SessionCooldown,
}

fn calculate_mint_amount(base_mint: u64, burn_amount: u64, curve_start_burn: u64, min_rate_scaled: u64) -> Result<u64> {
    const SCALE: u128 = 1_000_000;
    if curve_start_burn == 0 || min_rate_scaled == 0 {
        return Err(error!(RunnerError::InvalidCurveParams));
    }

    let rate_scaled: u128 = if burn_amount <= curve_start_burn {
        SCALE
    } else {
        // rate = sqrt(T / B) with floor
        let t = curve_start_burn as u128;
        let b = burn_amount as u128;
        let ratio_scaled_sq = t
            .checked_mul(SCALE)
            .and_then(|v| v.checked_mul(SCALE))
            .ok_or(RunnerError::MathOverflow)?
            .checked_div(b)
            .ok_or(RunnerError::MathOverflow)?;
        let mut x = ratio_scaled_sq;
        let mut y = (x + 1) / 2;
        while y < x {
            x = y;
            y = (x + ratio_scaled_sq / x) / 2;
        }
        let floor = min_rate_scaled as u128;
        if x < floor { floor } else { x }
    };

    let mint = (base_mint as u128)
        .checked_mul(rate_scaled)
        .ok_or(RunnerError::MathOverflow)?
        .checked_div(SCALE)
        .ok_or(RunnerError::MathOverflow)?;
    Ok(mint as u64)
}
