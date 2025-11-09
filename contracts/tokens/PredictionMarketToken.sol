// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract PredictionMarketToken is ERC20 {
    error PredictionMarketToken__OnlyPredictionMarketCanMint();
    error PredictionMarketToken__OnlyPredictionMarketCanBurn();
    error PredictionMarketToken__LiquidityProviderCantTransfer();

    address public predictionMarket;
    address public liquidityProvider;

    constructor(
        string memory name_,
        string memory symbol_,
        address liquidityProvider_,
        uint256 initialSupply_
    ) ERC20(name_, symbol_) {
        predictionMarket = msg.sender;
        liquidityProvider = liquidityProvider_;
        _mint(msg.sender, initialSupply_);
    }

    function mint(address to, uint256 amount) external {
        if (msg.sender != predictionMarket) {
            revert PredictionMarketToken__OnlyPredictionMarketCanMint();
        }
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external {
        if (msg.sender != predictionMarket) {
            revert PredictionMarketToken__OnlyPredictionMarketCanBurn();
        }
        _burn(from, amount);
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        if (msg.sender == liquidityProvider) {
            revert PredictionMarketToken__LiquidityProviderCantTransfer();
        }
        return super.transfer(to, amount);
    }

    function transferFrom(address from, address to, uint256 amount) public override returns (bool) {
        if (from == liquidityProvider) {
            revert PredictionMarketToken__LiquidityProviderCantTransfer();
        }
        return super.transferFrom(from, to, amount);
    }
}

