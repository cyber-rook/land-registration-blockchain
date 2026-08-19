// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract LandRegistry {
    // Categories using Enum
    enum Category { Agricultural, Residential, Commercial, Government }

    struct Land {
        uint256 surveyNumber;
        string location;
        string ownerName;
        string aadharNumber;
        address owner;
        bool isRegistered;
        bool isForSale;
        uint256 price;
        Category category;
    }

    mapping(uint256 => Land) public lands;
    uint256[] public surveyNumbers;

    event LandRegistered(
        uint256 indexed surveyNumber, 
        string location, 
        string ownerName, 
        address indexed owner, 
        Category category
    );

    event OwnershipTransferred(
        uint256 indexed surveyNumber, 
        address indexed previousOwner, 
        address indexed newOwner
    );

    // Register land function matching frontend parameters
    function registerLand(
        uint256 _surveyNumber, 
        string memory _location, 
        string memory _ownerName, 
        string memory _aadharNumber, 
        uint8 _category
    ) public {
        require(!lands[_surveyNumber].isRegistered, "Land already registered");
        require(_category <= uint8(Category.Government), "Invalid category");

        lands[_surveyNumber] = Land(
            _surveyNumber, 
            _location, 
            _ownerName, 
            _aadharNumber, 
            msg.sender, 
            true, 
            false, 
            0, 
            Category(_category)
        );

        surveyNumbers.push(_surveyNumber);

        emit LandRegistered(_surveyNumber, _location, _ownerName, msg.sender, Category(_category));
    }

    // Get land record formatted for Ethers.js tuple destructuring
    function getLand(uint256 _surveyNumber) public view returns (
        uint256 surveyNumber,
        string memory location,
        string memory ownerName,
        string memory aadharNumber,
        address owner,
        bool isRegistered,
        bool isForSale,
        uint256 price,
        Category category
    ) {
        Land memory l = lands[_surveyNumber];
        require(l.isRegistered, "Land record not found");
        return (
            l.surveyNumber, 
            l.location, 
            l.ownerName, 
            l.aadharNumber, 
            l.owner, 
            l.isRegistered, 
            l.isForSale, 
            l.price, 
            l.category
        );
    }

    // Return array of all survey numbers for the gallery section
    function getAllSurveyNumbers() public view returns (uint256[] memory) {
        return surveyNumbers;
    }

    // Execute ownership transfer
    function transferOwnership(uint256 _surveyNumber, address _newOwner) public {
        require(lands[_surveyNumber].isRegistered, "Land record not found");
        require(lands[_surveyNumber].owner == msg.sender, "Only current owner can transfer");
        require(_newOwner != address(0), "Invalid new owner address");

        address previousOwner = lands[_surveyNumber].owner;
        lands[_surveyNumber].owner = _newOwner;

        emit OwnershipTransferred(_surveyNumber, previousOwner, _newOwner);
    }
}