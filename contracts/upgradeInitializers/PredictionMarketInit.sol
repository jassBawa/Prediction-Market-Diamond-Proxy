// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import { LibDiamond } from "../libraries/LibDiamond.sol";
import { LibPredictionMarket } from "../libraries/LibPredictionMarket.sol";
import { PredictionMarketToken } from "../tokens/PredictionMarketToken.sol";
import { IPredictionMarketToken } from "../interfaces/IPredictionMarketToken.sol";
import { IDiamondLoupe } from "../interfaces/IDiamondLoupe.sol";
import { IDiamondCut } from "../interfaces/IDiamondCut.sol";
import { IERC173 } from "../interfaces/IERC173.sol";
import { IERC165 } from "../interfaces/IERC165.sol";

contract PredictionMarketInit {
    using LibPredictionMarket for LibPredictionMarket.PredictionMarketStorage;

    struct InitArgs {
        address liquidityProvider;
        address oracle;
        string question;
        uint256 initialTokenValue;
        uint8 initialYesProbability;
        uint8 percentageToLock;
    }

    function init(InitArgs calldata args) external payable {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();

        if (ps.yesToken != address(0)) {
            revert LibPredictionMarket.PredictionMarket__AlreadyInitialized();
        }

        LibDiamond.DiamondStorage storage ds = LibDiamond.diamondStorage();
        ds.supportedInterfaces[type(IERC165).interfaceId] = true;
        ds.supportedInterfaces[type(IDiamondCut).interfaceId] = true;
        ds.supportedInterfaces[type(IDiamondLoupe).interfaceId] = true;
        ds.supportedInterfaces[type(IERC173).interfaceId] = true;

        if (msg.value == 0) {
            revert LibPredictionMarket.PredictionMarket__MustProvideETHForInitialLiquidity();
        }
        if (args.initialYesProbability >= 100 || args.initialYesProbability == 0) {
            revert LibPredictionMarket.PredictionMarket__InvalidProbability();
        }
        if (args.percentageToLock >= 100 || args.percentageToLock == 0) {
            revert LibPredictionMarket.PredictionMarket__InvalidPercentageToLock();
        }
        if (args.initialTokenValue == 0) {
            revert LibPredictionMarket.PredictionMarket__InitialTokenValueCannotBeZero();
        }
        if (args.liquidityProvider == address(0)) {
            revert LibPredictionMarket.PredictionMarket__InvalidLiquidityProvider();
        }
        if (args.oracle == address(0)) {
            revert LibPredictionMarket.PredictionMarket__InvalidOracle();
        }

        ps.oracle = args.oracle;
        ps.liquidityProvider = args.liquidityProvider;
        ps.question = args.question;
        ps.initialTokenValue = args.initialTokenValue;
        ps.initialYesProbability = args.initialYesProbability;
        ps.percentageLocked = args.percentageToLock;
        ps.ethCollateral = msg.value;
        ps.lpTradingRevenue = 0;
        ps.winningToken = address(0);
        ps.isReported = false;

        uint256 initialTokenAmount = (msg.value * LibPredictionMarket.PRECISION) / args.initialTokenValue;

        PredictionMarketToken yesToken = new PredictionMarketToken(
            "Yes",
            "Y",
            args.liquidityProvider,
            initialTokenAmount
        );
        PredictionMarketToken noToken = new PredictionMarketToken(
            "No",
            "N",
            args.liquidityProvider,
            initialTokenAmount
        );

        ps.yesToken = address(yesToken);
        ps.noToken = address(noToken);

        uint256 initialYesAmountLocked = (initialTokenAmount *
            args.initialYesProbability *
            args.percentageToLock *
            2) / 10_000;
        uint256 initialNoAmountLocked = (initialTokenAmount *
            (100 - args.initialYesProbability) *
            args.percentageToLock *
            2) / 10_000;

        bool successYes = IPredictionMarketToken(ps.yesToken).transfer(
            args.liquidityProvider,
            initialYesAmountLocked
        );
        bool successNo = IPredictionMarketToken(ps.noToken).transfer(
            args.liquidityProvider,
            initialNoAmountLocked
        );

        if (!successYes || !successNo) {
            revert LibPredictionMarket.PredictionMarket__TokenTransferFailed();
        }
    }
}

