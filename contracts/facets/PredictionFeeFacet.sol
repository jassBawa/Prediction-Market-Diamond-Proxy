// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import { LibDiamond } from "../libraries/LibDiamond.sol";
import { LibPredictionMarket } from "../libraries/LibPredictionMarket.sol";

contract PredictionFeeFacet {
    using LibPredictionMarket for LibPredictionMarket.PredictionMarketStorage;
    
    event FeeCollected(address indexed collector, uint256 amount);
    event TradingFeeUpdated(uint256 oldFee, uint256 newFee);
    
    function setTradingFee(uint256 feePercentage) external {
        LibDiamond.enforceIsContractOwner();
        require(feePercentage <= 1000, "Fee cannot exceed 10%"); // 1000 = 10% (basis points)
        
        LibPredictionMarket.PredictionMarketStorage storage ps = 
            LibPredictionMarket.predictionMarketStorage();
        
        uint256 oldFee = ps.tradingFeePercentage;
        ps.tradingFeePercentage = feePercentage;
        
        emit TradingFeeUpdated(oldFee, feePercentage);
    }
    
    function getTradingFee() external view returns (uint256) {
        LibPredictionMarket.PredictionMarketStorage storage ps = 
            LibPredictionMarket.predictionMarketStorage();
        return ps.tradingFeePercentage;
    }
    
    function collectFees() external {
        LibDiamond.enforceIsContractOwner();
        
        LibPredictionMarket.PredictionMarketStorage storage ps = 
            LibPredictionMarket.predictionMarketStorage();
        
        uint256 feesCollected = ps.accumulatedFees;
        require(feesCollected > 0, "No fees to collect");
        
        ps.accumulatedFees = 0;
        
        (bool success, ) = msg.sender.call{ value: feesCollected }("");
        require(success, "Fee transfer failed");
        
        emit FeeCollected(msg.sender, feesCollected);
    }
    
    function getAccumulatedFees() external view returns (uint256) {
        LibPredictionMarket.PredictionMarketStorage storage ps = 
            LibPredictionMarket.predictionMarketStorage();
        return ps.accumulatedFees;
    }


}