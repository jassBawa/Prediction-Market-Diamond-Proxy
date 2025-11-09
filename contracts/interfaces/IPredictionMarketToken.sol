// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

interface IPredictionMarketToken {
    function name() external view returns (string memory);

    function balanceOf(address account) external view returns (uint256);

    function totalSupply() external view returns (uint256);

    function transfer(address to, uint256 amount) external returns (bool);

    function transferFrom(address from, address to, uint256 amount) external returns (bool);

    function mint(address to, uint256 amount) external;

    function burn(address from, uint256 amount) external;

    function allowance(address owner, address spender) external view returns (uint256);
}

