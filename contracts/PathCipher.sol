pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract PathCipher is ZamaEthereumConfig {
    
    struct ArbitragePath {
        string pathId;                  
        euint32 encryptedPath;          
        uint256 profitPotential;        
        uint256 riskFactor;             
        string description;             
        address creator;                
        uint256 timestamp;              
        uint32 decryptedPath;           
        bool isVerified;                
    }
    
    mapping(string => ArbitragePath) public arbitragePaths;
    string[] public pathIds;
    
    event PathCreated(string indexed pathId, address indexed creator);
    event PathDecrypted(string indexed pathId, uint32 decryptedPath);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createPath(
        string calldata pathId,
        string calldata name,
        externalEuint32 encryptedPath,
        bytes calldata inputProof,
        uint256 profitPotential,
        uint256 riskFactor,
        string calldata description
    ) external {
        require(bytes(arbitragePaths[pathId].pathId).length == 0, "Path already exists");
        require(FHE.isInitialized(FHE.fromExternal(encryptedPath, inputProof)), "Invalid encrypted input");
        
        arbitragePaths[pathId] = ArbitragePath({
            pathId: name,
            encryptedPath: FHE.fromExternal(encryptedPath, inputProof),
            profitPotential: profitPotential,
            riskFactor: riskFactor,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedPath: 0,
            isVerified: false
        });
        
        FHE.allowThis(arbitragePaths[pathId].encryptedPath);
        FHE.makePubliclyDecryptable(arbitragePaths[pathId].encryptedPath);
        
        pathIds.push(pathId);
        emit PathCreated(pathId, msg.sender);
    }
    
    function verifyPath(
        string calldata pathId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(arbitragePaths[pathId].pathId).length > 0, "Path does not exist");
        require(!arbitragePaths[pathId].isVerified, "Path already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(arbitragePaths[pathId].encryptedPath);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        arbitragePaths[pathId].decryptedPath = decodedValue;
        arbitragePaths[pathId].isVerified = true;
        
        emit PathDecrypted(pathId, decodedValue);
    }
    
    function getEncryptedPath(string calldata pathId) external view returns (euint32) {
        require(bytes(arbitragePaths[pathId].pathId).length > 0, "Path does not exist");
        return arbitragePaths[pathId].encryptedPath;
    }
    
    function getPathData(string calldata pathId) external view returns (
        string memory name,
        uint256 profitPotential,
        uint256 riskFactor,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedPath
    ) {
        require(bytes(arbitragePaths[pathId].pathId).length > 0, "Path does not exist");
        ArbitragePath storage data = arbitragePaths[pathId];
        
        return (
            data.pathId,
            data.profitPotential,
            data.riskFactor,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedPath
        );
    }
    
    function getAllPathIds() external view returns (string[] memory) {
        return pathIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}