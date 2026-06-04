// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract LandRegistry {
    struct Land {
        uint256 surveyNumber; // Use Survey Number instead of ID
        string location;
        string ownerName;      // Added
        string aadharNumber;   // Added
        address owner;
        bool isRegistered;
        bool isForSale;
        uint256 price;
    }

    mapping(uint256 => Land) public lands;
    uint256[] public allSurveyNumbers; // Track for Gallery

    event LandRegistered(uint256 indexed surveyNumber, string location, address indexed owner);
    event OwnershipTransferred(uint256 indexed surveyNumber, address indexed oldOwner, address indexed newOwner);
    event LandPutForSale(uint256 indexed surveyNumber, uint256 price);

    function registerLand(uint256 _surveyNumber, string memory _location, string memory _name, string memory _aadhar) public {
        require(!lands[_surveyNumber].isRegistered, "Survey Number already exists");
        
        lands[_surveyNumber] = Land({
            surveyNumber: _surveyNumber,
            location: _location,
            ownerName: _name,
            aadharNumber: _aadhar,
            owner: msg.sender,
            isRegistered: true,
            isForSale: false,
            price: 0
        });
        
        allSurveyNumbers.push(_surveyNumber);
        emit LandRegistered(_surveyNumber, _location, msg.sender);
    }

    function putForSale(uint256 _surveyNumber, uint256 _price) public {
        require(lands[_surveyNumber].isRegistered, "Land not registered");
        require(lands[_surveyNumber].owner == msg.sender, "Not the owner");
        lands[_surveyNumber].isForSale = true;
        lands[_surveyNumber].price = _price;
        emit LandPutForSale(_surveyNumber, _price);
    }
    function getLand(uint256 _surveyNumber) public view returns (Land memory) {
        require(lands[_surveyNumber].isRegistered, "Land not found");
        return lands[_surveyNumber];
    }

    function getAllSurveyNumbers() public view returns (uint256[] memory) {
        return allSurveyNumbers;
    }
}