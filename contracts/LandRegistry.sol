// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract LandRegistry {
    enum Category { Agricultural, Residential, Commercial, Government }

    struct Land {
        uint256 surveyNumber;
        string location;
        string ownerName;
        bytes32 identityCommitment; // Salted Keccak-256 hash (zero raw PII)
        address registrar;          // Authorized Tahsildar / Sub-Registrar node
        bool isRegistered;
        Category category;
        uint256 registeredAt;
        uint256 transferCount;
    }

    address public superAdmin;
    mapping(address => bool) public authorizedRegistrars;
    mapping(uint256 => Land) public lands;
    uint256[] public surveyNumbers;

    event RegistrarAuthorized(address indexed registrar, bool status);

    event LandRegistered(
        uint256 indexed surveyNumber,
        string location,
        string ownerName,
        address indexed registrar,
        Category category,
        uint256 timestamp
    );

    event OwnershipTransferred(
        uint256 indexed surveyNumber,
        string previousOwnerName,
        string newOwnerName,
        address indexed executingRegistrar,
        uint256 timestamp
    );

    modifier onlySuperAdmin() {
        require(msg.sender == superAdmin, "Only super admin allowed");
        _;
    }

    modifier onlyRegistrar() {
        require(authorizedRegistrars[msg.sender], "Caller is not an authorized Tahsildar/Registrar");
        _;
    }

    constructor() {
        superAdmin = msg.sender;
        authorizedRegistrars[msg.sender] = true;
    }

    function setRegistrarAuthorization(address _registrar, bool _status) public onlySuperAdmin {
        require(_registrar != address(0), "Invalid registrar address");
        authorizedRegistrars[_registrar] = _status;
        emit RegistrarAuthorized(_registrar, _status);
    }

    function registerLand(
        uint256 _surveyNumber,
        string memory _location,
        string memory _ownerName,
        bytes32 _identityCommitment,
        uint8 _category
    ) public onlyRegistrar {
        require(!lands[_surveyNumber].isRegistered, "Survey number already registered");
        require(_category <= uint8(Category.Government), "Invalid category");
        require(_identityCommitment != bytes32(0), "Invalid identity commitment");
        require(bytes(_ownerName).length > 0, "Owner name required");

        lands[_surveyNumber] = Land({
            surveyNumber: _surveyNumber,
            location: _location,
            ownerName: _ownerName,
            identityCommitment: _identityCommitment,
            registrar: msg.sender,
            isRegistered: true,
            category: Category(_category),
            registeredAt: block.timestamp,
            transferCount: 0
        });

        surveyNumbers.push(_surveyNumber);

        emit LandRegistered(
            _surveyNumber,
            _location,
            _ownerName,
            msg.sender,
            Category(_category),
            block.timestamp
        );
    }

    function transferOwnership(
        uint256 _surveyNumber,
        string memory _newOwnerName,
        bytes32 _newIdentityCommitment
    ) public onlyRegistrar {
        require(lands[_surveyNumber].isRegistered, "Land record not found");
        require(bytes(_newOwnerName).length > 0, "New owner name required");
        require(_newIdentityCommitment != bytes32(0), "Invalid buyer identity commitment");

        string memory previousOwnerName = lands[_surveyNumber].ownerName;
        lands[_surveyNumber].ownerName = _newOwnerName;
        lands[_surveyNumber].identityCommitment = _newIdentityCommitment;
        lands[_surveyNumber].registrar = msg.sender;
        lands[_surveyNumber].transferCount += 1;

        emit OwnershipTransferred(
            _surveyNumber,
            previousOwnerName,
            _newOwnerName,
            msg.sender,
            block.timestamp
        );
    }

    function getLand(uint256 _surveyNumber) public view returns (
        uint256 surveyNumber,
        string memory location,
        string memory ownerName,
        bytes32 identityCommitment,
        address registrar,
        bool isRegistered,
        Category category,
        uint256 registeredAt,
        uint256 transferCount
    ) {
        Land memory l = lands[_surveyNumber];
        require(l.isRegistered, "Land record not found");
        return (
            l.surveyNumber,
            l.location,
            l.ownerName,
            l.identityCommitment,
            l.registrar,
            l.isRegistered,
            l.category,
            l.registeredAt,
            l.transferCount
        );
    }

    function verifyIdentityCommitment(uint256 _surveyNumber, bytes32 _commitment) public view returns (bool) {
        require(lands[_surveyNumber].isRegistered, "Land record not found");
        return lands[_surveyNumber].identityCommitment == _commitment;
    }

    function getAllSurveyNumbers() public view returns (uint256[] memory) {
        return surveyNumbers;
    }
}