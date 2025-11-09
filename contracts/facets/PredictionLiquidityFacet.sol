// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import { LibDiamond } from "../libraries/LibDiamond.sol";
import { LibPredictionMarket } from "../libraries/LibPredictionMarket.sol";
import { IPredictionMarketToken } from "../interfaces/IPredictionMarketToken.sol";

contract PredictionLiquidityFacet {
    using LibPredictionMarket for LibPredictionMarket.PredictionMarketStorage;

    event LiquidityAdded(address indexed provider, uint256 ethAmount, uint256 tokensAmount);
    event LiquidityRemoved(address indexed provider, uint256 ethAmount, uint256 tokensAmount);

    function addLiquidity() external payable {
        LibDiamond.enforceIsContractOwner();

        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        ps.enforcePredictionNotReported();

        ps.ethCollateral += msg.value;

        uint256 tokensAmount = (msg.value * LibPredictionMarket.PRECISION) / ps.initialTokenValue;

        IPredictionMarketToken yesToken = IPredictionMarketToken(ps.yesToken);
        IPredictionMarketToken noToken = IPredictionMarketToken(ps.noToken);

        yesToken.mint(address(this), tokensAmount);
        noToken.mint(address(this), tokensAmount);

        emit LiquidityAdded(msg.sender, msg.value, tokensAmount);
    }

    function removeLiquidity(uint256 ethToWithdraw) external {
        LibDiamond.enforceIsContractOwner();

        LibPredictionMarket.PredictionMarketStorage storage ps = LibPredictionMarket
            .predictionMarketStorage();
        ps.enforcePredictionNotReported();
        ps.enterNonReentrant();

        uint256 amountTokenToBurn = (ethToWithdraw / ps.initialTokenValue) * LibPredictionMarket.PRECISION;

        IPredictionMarketToken yesToken = IPredictionMarketToken(ps.yesToken);
        IPredictionMarketToken noToken = IPredictionMarketToken(ps.noToken);

        if (amountTokenToBurn > yesToken.balanceOf(address(this))) {
            revert LibPredictionMarket.PredictionMarket__InsufficientTokenReserve(
                LibPredictionMarket.Outcome.YES,
                amountTokenToBurn
            );
        }

        if (amountTokenToBurn > noToken.balanceOf(address(this))) {
            revert LibPredictionMarket.PredictionMarket__InsufficientTokenReserve(
                LibPredictionMarket.Outcome.NO,
                amountTokenToBurn
            );
        }

        ps.ethCollateral -= ethToWithdraw;

        yesToken.burn(address(this), amountTokenToBurn);
        noToken.burn(address(this), amountTokenToBurn);

        (bool success, ) = msg.sender.call{ value: ethToWithdraw }("");
        if (!success) {
            ps.exitNonReentrant();
            revert LibPredictionMarket.PredictionMarket__ETHTransferFailed();
        }

        ps.exitNonReentrant();

        emit LiquidityRemoved(msg.sender, ethToWithdraw, amountTokenToBurn);
    }
}

