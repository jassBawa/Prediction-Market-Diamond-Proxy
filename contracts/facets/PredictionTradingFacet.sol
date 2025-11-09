// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import { LibPredictionMarket } from "../libraries/LibPredictionMarket.sol";
import { IPredictionMarketToken } from "../interfaces/IPredictionMarketToken.sol";

contract PredictionTradingFacet {
    using LibPredictionMarket for LibPredictionMarket.PredictionMarketStorage;

    event TokensPurchased(
        address indexed buyer,
        LibPredictionMarket.Outcome outcome,
        uint256 amount,
        uint256 ethAmount
    );
    event TokensSold(
        address indexed seller,
        LibPredictionMarket.Outcome outcome,
        uint256 amount,
        uint256 ethAmount
    );

    function buyTokensWithETH(
        LibPredictionMarket.Outcome outcome,
        uint256 amountTokenToBuy
    ) external payable {
        LibPredictionMarket.enforceAmountGreaterThanZero(amountTokenToBuy);

        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        ps.enforcePredictionNotReported();
        LibPredictionMarket.enforceNotOwner();

        uint256 ethNeeded = getBuyPriceInEth(outcome, amountTokenToBuy);
        if (msg.value != ethNeeded) {
            revert LibPredictionMarket.PredictionMarket__MustSendExactETHAmount();
        }

        (IPredictionMarketToken optionToken, ) = _outcomeTokens(outcome, ps);

        if (amountTokenToBuy > optionToken.balanceOf(address(this))) {
            revert LibPredictionMarket.PredictionMarket__InsufficientTokenReserve(outcome, amountTokenToBuy);
        }

        ps.lpTradingRevenue += msg.value;

        bool success = optionToken.transfer(msg.sender, amountTokenToBuy);
        if (!success) {
            revert LibPredictionMarket.PredictionMarket__TokenTransferFailed();
        }

        emit TokensPurchased(msg.sender, outcome, amountTokenToBuy, msg.value);
    }


    function sellTokensForEth(
        LibPredictionMarket.Outcome outcome,
        uint256 tradingAmount
    ) external {
        LibPredictionMarket.enforceAmountGreaterThanZero(tradingAmount);

        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();

        ps.enforcePredictionNotReported();
        LibPredictionMarket.enforceNotOwner();
        ps.enterNonReentrant();

        (IPredictionMarketToken optionToken, ) = _outcomeTokens(outcome, ps);
        uint256 userBalance = optionToken.balanceOf(msg.sender);
        if (userBalance < tradingAmount) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__InsufficientBalance(tradingAmount, userBalance);
        }

        uint256 allowance = optionToken.allowance(msg.sender, address(this));
        if (allowance < tradingAmount) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__InsufficientAllowance(tradingAmount, allowance);
        }

        uint256 ethToReceive = getSellPriceInEth(outcome, tradingAmount);

        bool success = optionToken.transferFrom(msg.sender, address(this), tradingAmount);

        if (!success) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__TokenTransferFailed();
        }

        uint256 totalAvailable = ps.ethCollateral + ps.lpTradingRevenue;
        if (totalAvailable < ethToReceive) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__InsufficientLiquidity();
        }

        uint256 fromCollateral = ethToReceive <= ps.ethCollateral ? ethToReceive : ps.ethCollateral;
        ps.ethCollateral -= fromCollateral;
        uint256 remaining = ethToReceive - fromCollateral;
        if (remaining > 0) {
            ps.lpTradingRevenue -= remaining;
        }

        require(address(this).balance >= ethToReceive, "Insufficient contract ETH");

        (bool sent, ) = msg.sender.call{ value: ethToReceive }("");
        if (!sent) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__ETHTransferFailed();
        }

        ps.exitNonReentrant();

        emit TokensSold(msg.sender, outcome, tradingAmount, ethToReceive);
    }

    function getBuyPriceInEth(
        LibPredictionMarket.Outcome outcome,
        uint256 tradingAmount
    ) public view returns (uint256) {
        return _calculatePriceInEth(outcome, tradingAmount, false);
    }

    function getSellPriceInEth(
        LibPredictionMarket.Outcome outcome,
        uint256 tradingAmount
    ) public view returns (uint256) {
        return _calculatePriceInEth(outcome, tradingAmount, true);
    }

    function _calculatePriceInEth(
        LibPredictionMarket.Outcome outcome,
        uint256 tradingAmount,
        bool isSelling
    ) internal view returns (uint256) {
        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();

        (uint256 currentTokenReserve, uint256 currentOtherTokenReserve) = _getCurrentReserves(outcome, ps);

        if (!isSelling && currentTokenReserve < tradingAmount) {
            revert LibPredictionMarket.PredictionMarket__InsufficientLiquidity();
        }

        IPredictionMarketToken yesToken = IPredictionMarketToken(ps.yesToken);
        uint256 totalTokenSupply = yesToken.totalSupply();

        uint256 currentTokenSoldBefore = totalTokenSupply - currentTokenReserve;
        uint256 currentOtherTokenSold = totalTokenSupply - currentOtherTokenReserve;

        uint256 totalTokensSoldBefore = currentTokenSoldBefore + currentOtherTokenSold;
        uint256 probabilityBefore = totalTokensSoldBefore == 0
            ? _initialOutcomeProbability(outcome, ps)
            : _calculateProbability(currentTokenSoldBefore, totalTokensSoldBefore);

        uint256 currentTokenReserveAfter = isSelling
            ? currentTokenReserve + tradingAmount
            : currentTokenReserve - tradingAmount;
        uint256 currentTokenSoldAfter = totalTokenSupply - currentTokenReserveAfter;

        uint256 totalTokensSoldAfter = isSelling
            ? totalTokensSoldBefore - tradingAmount
            : totalTokensSoldBefore + tradingAmount;

        uint256 probabilityAfter = totalTokensSoldAfter == 0
            ? _initialOutcomeProbability(outcome, ps)
            : _calculateProbability(currentTokenSoldAfter, totalTokensSoldAfter);

        uint256 probabilityAvg = (probabilityBefore + probabilityAfter) / 2;
        return
            (ps.initialTokenValue * probabilityAvg * tradingAmount) /
            (LibPredictionMarket.PRECISION * LibPredictionMarket.PRECISION);
    }

    function _getCurrentReserves(
        LibPredictionMarket.Outcome outcome,
        LibPredictionMarket.PredictionMarketStorage storage ps
    ) internal view returns (uint256, uint256) {
        (IPredictionMarketToken optionToken, IPredictionMarketToken otherToken) = _outcomeTokens(outcome, ps);

        return (optionToken.balanceOf(address(this)), otherToken.balanceOf(address(this)));
    }

    function _calculateProbability(uint256 tokensSold, uint256 totalSold) internal pure returns (uint256) {
        require(totalSold != 0, "PredictionTradingFacet: totalSold cannot be zero");
        return (tokensSold * LibPredictionMarket.PRECISION) / totalSold;
    }

    function _initialOutcomeProbability(
        LibPredictionMarket.Outcome outcome,
        LibPredictionMarket.PredictionMarketStorage storage ps
    ) internal view returns (uint256) {
        uint256 yesProbability = (ps.initialYesProbability * LibPredictionMarket.PRECISION) / 100;
        if (outcome == LibPredictionMarket.Outcome.YES) {
            return yesProbability;
        }
        return LibPredictionMarket.PRECISION - yesProbability;
    }

    function _outcomeTokens(
        LibPredictionMarket.Outcome outcome,
        LibPredictionMarket.PredictionMarketStorage storage ps
    )
        internal
        view
        returns (IPredictionMarketToken optionToken, IPredictionMarketToken otherToken)
    {
        if (outcome == LibPredictionMarket.Outcome.YES) {
            optionToken = IPredictionMarketToken(ps.yesToken);
            otherToken = IPredictionMarketToken(ps.noToken);
        } else {
            optionToken = IPredictionMarketToken(ps.noToken);
            otherToken = IPredictionMarketToken(ps.yesToken);
        }
    }
}

