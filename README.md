# Prediction Market with Diamond Proxy Pattern

A decentralized prediction market implementation using the [EIP-2535 Diamond Standard](https://eips.ethereum.org/EIPS/eip-2535). This project demonstrates a modular, upgradeable smart contract architecture for creating and managing prediction markets on Ethereum.

## Overview

This implementation combines the Diamond proxy pattern with a prediction market system, allowing users to:
- Trade YES/NO outcome tokens based on event predictions
- Add and remove liquidity
- Report outcomes via oracle
- Redeem winning tokens for ETH

The Diamond pattern provides upgradeability and modularity, allowing the prediction market logic to be extended or modified without changing the core contract address.

## Features

- **Diamond Proxy Pattern**: Modular, upgradeable architecture following EIP-2535
- **Prediction Market**: Binary outcome markets with automated market maker pricing
- **Liquidity Management**: Owner-controlled liquidity addition and removal
- **Trading**: Buy and sell outcome tokens with dynamic pricing
- **Oracle Reporting**: Trusted oracle reports final outcomes
- **Token Redemption**: Winners redeem tokens for ETH collateral
- **Reentrancy Protection**: Custom guards protecting all ETH-sending functions
- **Collateral Fallback**: Automatic liquidity sourcing from collateral when needed


## Installation

1. Clone this repository:
```bash
git clone https://github.com/jassBawa/Prediction-Market-Diamond-Proxy
cd Prediction-Market-Diamond-Proxy
```

2. Install dependencies:
```bash
npm install
```

## Quick Start

### Compile Contracts
```bash
npx hardhat compile
```

### Run Tests
Run all tests:
```bash
npx hardhat test
```

Run specific test file:
```bash
npx hardhat test test/predictionMarketTest.js
npx hardhat test test/diamondTest.js
```

Run tests with gas reporting:
```bash
REPORT_GAS=true npx hardhat test
```

### Deploy

Deploy to local network:
```bash
npx hardhat run scripts/deploy.js
```

Deploy to testnet (configure network in `hardhat.config.js`):
```bash
npx hardhat run scripts/deploy.js --network <network-name>
```

## Contract Architecture

### Core Contracts

- **Diamond.sol**: Main diamond proxy contract
- **DiamondCutFacet.sol**: Handles diamond upgrades
- **DiamondLoupeFacet.sol**: Diamond introspection functions
- **OwnershipFacet.sol**: Contract ownership management

### Prediction Market Facets

- **PredictionTradingFacet.sol**: Buy/sell outcome tokens
- **PredictionLiquidityFacet.sol**: Add/remove liquidity
- **PredictionLifecycleFacet.sol**: Market reporting and redemption

### Libraries

- **LibDiamond.sol**: Diamond storage and upgrade logic
- **LibPredictionMarket.sol**: Prediction market storage and helpers

### Tokens

- **PredictionMarketToken.sol**: ERC20 tokens for YES/NO outcomes

## How It Works

### Market Lifecycle

1. **Initialization**: Deploy diamond with prediction market question, initial probability, and ETH collateral
2. **Trading Phase**: Users buy/sell YES/NO tokens at dynamic prices
3. **Reporting**: Oracle reports the winning outcome
4. **Redemption**: Winners redeem tokens for ETH; owner withdraws LP revenue

### Pricing Mechanism

The market uses a probability-based pricing model:
- Token prices reflect the current probability of each outcome
- Prices adjust dynamically based on supply/demand
- LP earns the spread between buy and sell prices

### Security Features

- **Reentrancy Guards**: All ETH transfers protected by custom guards
- **CEI Pattern**: Checks-Effects-Interactions followed throughout
- **Access Control**: Owner and oracle restrictions enforced
- **Collateral Management**: Automatic fallback to collateral when needed

## Test Coverage

The test suite covers:
- Market initialization and configuration
- Liquidity management (add/remove)
- Token trading (buy/sell)
- Access control enforcement
- Market reporting and resolution
- Token redemption
- Edge cases and error conditions

## Upgrading the Diamond

The diamond can be upgraded by adding, replacing, or removing facets. See `test/diamondTest.js` for examples.

**Note**: Upgrade functionality is optional. You can deploy an immutable diamond by removing the `diamondCut` function after deployment.

## Usage Example

### Interacting with the Diamond

Use the facet ABI with the diamond address:

```javascript
// Using Hardhat/Ethers.js
const tradingFacet = await ethers.getContractAt('PredictionTradingFacet', diamondAddress)
const lifecycleFacet = await ethers.getContractAt('PredictionLifecycleFacet', diamondAddress)

// Buy YES tokens
const buyPrice = await tradingFacet.getBuyPriceInEth(0, amountToBuy)
await tradingFacet.buyTokensWithETH(0, amountToBuy, { value: buyPrice })

// Get market info
const prediction = await lifecycleFacet.getPrediction()
```

### Key Functions

**Trading:**
- `buyTokensWithETH(outcome, amount)` - Buy YES (0) or NO (1) tokens
- `sellTokensForEth(outcome, amount)` - Sell tokens back for ETH
- `getBuyPriceInEth(outcome, amount)` - Get current buy price
- `getSellPriceInEth(outcome, amount)` - Get current sell price

**Liquidity (Owner only):**
- `addLiquidity()` - Add ETH collateral and mint tokens
- `removeLiquidity(ethAmount)` - Remove liquidity before reporting

**Lifecycle:**
- `report(outcome)` - Oracle reports winning outcome
- `redeemWinningTokens(amount)` - Redeem winning tokens for ETH
- `resolveMarketAndWithdraw()` - Owner withdraws LP revenue
- `getPrediction()` - Get market state and info

## Development Notes

### Important Considerations

- The loupe functions are NOT gas-optimized and should be called off-chain
- Owner cannot participate in trading (enforced by `enforceNotOwner`)
- Liquidity provider tokens are locked and cannot be transferred
- Market is immutable after oracle reports outcome

### Gas Optimization Tips

- Cache storage reads in local variables
- Use `unchecked` blocks for safe arithmetic
- Batch multiple operations when possible

## Resources

### EIP-2535 Diamond Standard
- [EIP-2535 Specification](https://eips.ethereum.org/EIPS/eip-2535)
- [Diamond Standard Introduction](https://eip2535diamonds.substack.com/p/introduction-to-the-diamond-standard)
- [Awesome Diamonds](https://github.com/mudgen/awesome-diamonds)

## License

MIT License - see LICENSE file for details.

## Credits

Diamond implementation based on [Nick Mudge's reference implementation](https://github.com/mudgen/diamond-1-hardhat).

