// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import { LibDiamond } from "./LibDiamond.sol";

library LibPredictionMarket {
    bytes32 internal constant PREDICTION_MARKET_STORAGE_POSITION =
        keccak256("diamond.storage.prediction.market");

    uint256 constant PRECISION = 1e18;

    enum Outcome {
        YES,
        NO
    }

    struct PredictionMarketStorage {
        // configuration
        address oracle;
        address liquidityProvider;
        string question;
        uint256 initialTokenValue;
        uint256 initialYesProbability;
        uint256 percentageLocked;

        // token addresses
        address yesToken;
        address noToken;

        // state
        uint256 ethCollateral;
        uint256 lpTradingRevenue;
        address winningToken;
        bool isReported;
        uint256 reentrancyStatus;

        uint256 tradingFeePercentage;  
        uint256 accumulatedFees;
    }

    error PredictionMarket__MustProvideETHForInitialLiquidity();
    error PredictionMarket__InvalidProbability();
    error PredictionMarket__PredictionAlreadyReported();
    error PredictionMarket__OnlyOracleCanReport();
    error PredictionMarket__OwnerCannotCall();
    error PredictionMarket__PredictionNotReported();
    error PredictionMarket__InsufficientWinningTokens();
    error PredictionMarket__AmountMustBeGreaterThanZero();
    error PredictionMarket__MustSendExactETHAmount();
    error PredictionMarket__InsufficientTokenReserve(Outcome outcome, uint256 amountToken);
    error PredictionMarket__TokenTransferFailed();
    error PredictionMarket__ETHTransferFailed();
    error PredictionMarket__InsufficientBalance(uint256 tradingAmount, uint256 userBalance);
    error PredictionMarket__InsufficientAllowance(uint256 tradingAmount, uint256 allowance);
    error PredictionMarket__InsufficientLiquidity();
    error PredictionMarket__InvalidPercentageToLock();
    error PredictionMarket__AlreadyInitialized();
    error PredictionMarket__InitialTokenValueCannotBeZero();
    error PredictionMarket__InvalidOracle();
    error PredictionMarket__InvalidLiquidityProvider();
    error PredictionMarket__ReentrantCall();

    function predictionMarketStorage()
        internal
        pure
        returns (PredictionMarketStorage storage ps)
    {
        bytes32 position = PREDICTION_MARKET_STORAGE_POSITION;
        assembly {
            ps.slot := position
        }
    }

    function enforceAmountGreaterThanZero(uint256 amount) internal pure {
        if (amount == 0) {
            revert PredictionMarket__AmountMustBeGreaterThanZero();
        }
    }

    function enforcePredictionNotReported(
        PredictionMarketStorage storage ps
    ) internal view {
        if (ps.isReported) {
            revert PredictionMarket__PredictionAlreadyReported();
        }
    }

    function enforcePredictionReported(
        PredictionMarketStorage storage ps
    ) internal view {
        if (!ps.isReported) {
            revert PredictionMarket__PredictionNotReported();
        }
    }

    function enforceNotOwner() internal view {
        if (msg.sender == LibDiamond.contractOwner()) {
            revert PredictionMarket__OwnerCannotCall();
        }
    }

    function enterNonReentrant(
        PredictionMarketStorage storage ps
    ) internal {
        if (ps.reentrancyStatus == 1) {
            revert PredictionMarket__ReentrantCall();
        }
        ps.reentrancyStatus = 1;
    }

    function exitNonReentrant(
        PredictionMarketStorage storage ps
    ) internal {
        ps.reentrancyStatus = 0;
    }
}

