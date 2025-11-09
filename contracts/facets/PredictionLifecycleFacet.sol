// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import { LibDiamond } from "../libraries/LibDiamond.sol";
import { LibPredictionMarket } from "../libraries/LibPredictionMarket.sol";
import { IPredictionMarketToken } from "../interfaces/IPredictionMarketToken.sol";

contract PredictionLifecycleFacet {
    using LibPredictionMarket for LibPredictionMarket.PredictionMarketStorage;

    event WinningTokensRedeemed(
        address indexed redeemer,
        uint256 amount,
        uint256 ethAmount
    );
    event MarketReported(
        address indexed oracle,
        LibPredictionMarket.Outcome winningOutcome,
        address winningToken
    );
    event MarketResolved(address indexed resolver, uint256 totalEthToSend);

    modifier predictionNotReported() {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        ps.enforcePredictionNotReported();
        _;
    }

    modifier predictionReported() {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        ps.enforcePredictionReported();
        _;
    }

    modifier onlyOracle() {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        if (msg.sender != ps.oracle) {
            revert LibPredictionMarket.PredictionMarket__OnlyOracleCanReport();
        }
        _;
    }

    function report(LibPredictionMarket.Outcome winningOutcome)
        external
        predictionNotReported
        onlyOracle
    {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();

        ps.winningToken = winningOutcome == LibPredictionMarket.Outcome.YES
            ? ps.yesToken
            : ps.noToken;
        ps.isReported = true;

        emit MarketReported(msg.sender, winningOutcome, ps.winningToken);
    }

    function resolveMarketAndWithdraw()
        external
        predictionReported
        returns (uint256 ethRedeemed)
    {
        LibDiamond.enforceIsContractOwner();

        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        ps.enterNonReentrant();

        IPredictionMarketToken winningToken = IPredictionMarketToken(ps.winningToken);
        uint256 contractWinningTokens = winningToken.balanceOf(address(this));

        if (contractWinningTokens > 0) {
            ethRedeemed =
                (contractWinningTokens * ps.initialTokenValue) /
                LibPredictionMarket.PRECISION;

            if (ethRedeemed > ps.ethCollateral) {
                ethRedeemed = ps.ethCollateral;
            }

            ps.ethCollateral -= ethRedeemed;
            winningToken.burn(address(this), contractWinningTokens);
        }

        uint256 totalEthToSend = ethRedeemed + ps.lpTradingRevenue;

        require(address(this).balance >= totalEthToSend, "Insufficient contract ETH for withdraw");
        ps.lpTradingRevenue = 0;

        (bool success, ) = msg.sender.call{ value: totalEthToSend }("");
        if (!success) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__ETHTransferFailed();
        }

        ps.exitNonReentrant();

        emit MarketResolved(msg.sender, totalEthToSend);

        return ethRedeemed;
    }

    function redeemWinningTokens(uint256 amount)
        external
        predictionReported
    {
        LibPredictionMarket.enforceAmountGreaterThanZero(amount);

        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        LibPredictionMarket.enforceNotOwner();
        ps.enterNonReentrant();

        IPredictionMarketToken winningToken = IPredictionMarketToken(ps.winningToken);

        if (winningToken.balanceOf(msg.sender) < amount) {
            revert LibPredictionMarket.PredictionMarket__InsufficientWinningTokens();
        }


        uint256 ethToReceive = (amount * ps.initialTokenValue) / LibPredictionMarket.PRECISION;

        require(address(this).balance >= ethToReceive, "Insufficient contract ETH");
        require(ps.ethCollateral >= ethToReceive, "Insufficient ethCollateral");
        
        ps.ethCollateral -= ethToReceive;
        winningToken.burn(msg.sender, amount);

        (bool success, ) = msg.sender.call{ value: ethToReceive }("");
        if (!success) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__ETHTransferFailed();
        }

        ps.exitNonReentrant();

        emit WinningTokensRedeemed(msg.sender, amount, ethToReceive);
    }

    function getPrediction()
        external
        view
        returns (
            string memory question,
            string memory outcome1,
            string memory outcome2,
            address oracle,
            uint256 initialTokenValue,
            uint256 yesTokenReserve,
            uint256 noTokenReserve,
            bool isReported,
            address yesToken,
            address noToken,
            address winningToken,
            uint256 ethCollateral,
            uint256 lpTradingRevenue,
            address predictionMarketOwner,
            uint256 initialProbability,
            uint256 percentageLocked
        )
    {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();

        IPredictionMarketToken yes = IPredictionMarketToken(ps.yesToken);
        IPredictionMarketToken no = IPredictionMarketToken(ps.noToken);

        oracle = ps.oracle;
        initialTokenValue = ps.initialTokenValue;
        percentageLocked = ps.percentageLocked;
        initialProbability = ps.initialYesProbability;
        question = ps.question;
        ethCollateral = ps.ethCollateral;
        lpTradingRevenue = ps.lpTradingRevenue;
        predictionMarketOwner = LibDiamond.contractOwner();
        yesToken = ps.yesToken;
        noToken = ps.noToken;
        outcome1 = yes.name();
        outcome2 = no.name();
        yesTokenReserve = yes.balanceOf(address(this));
        noTokenReserve = no.balanceOf(address(this));
        isReported = ps.isReported;
        winningToken = ps.winningToken;
    }
}

