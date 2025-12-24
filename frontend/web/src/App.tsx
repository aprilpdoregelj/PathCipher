import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface PathData {
  id: string;
  name: string;
  encryptedProfit: string;
  publicRisk: number;
  publicEfficiency: number;
  description: string;
  timestamp: number;
  creator: string;
  isVerified: boolean;
  decryptedValue?: number;
}

interface Statistics {
  totalPaths: number;
  verifiedPaths: number;
  averageRisk: number;
  averageEfficiency: number;
  potentialProfit: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [paths, setPaths] = useState<PathData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newPathData, setNewPathData] = useState({ name: "", profit: "", risk: "", efficiency: "", description: "" });
  const [selectedPath, setSelectedPath] = useState<PathData | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [userHistory, setUserHistory] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<{id: number, message: string, timestamp: number}[]>([
    { id: 1, message: "System initialized with FHE encryption layer", timestamp: Date.now() },
    { id: 2, message: "New arbitrage opportunity detected on Ethereum", timestamp: Date.now() - 3600000 },
    { id: 3, message: "Path optimization algorithm updated", timestamp: Date.now() - 7200000 }
  ]);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [profitChartData, setProfitChartData] = useState<number[]>([0, 0, 0, 0, 0]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed. Please check your wallet connection." 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadPaths();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadPaths = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        setPaths([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const pathsList: PathData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          pathsList.push({
            id: businessId,
            name: businessData.name,
            encryptedProfit: "Encrypted",
            publicRisk: Number(businessData.publicValue1) || 0,
            publicEfficiency: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setPaths(pathsList);
      updateChartData(pathsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data from blockchain" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setPaths([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateChartData = (paths: PathData[]) => {
    if (paths.length === 0) {
      setProfitChartData([0, 0, 0, 0, 0]);
      return;
    }
    
    const verifiedPaths = paths.filter(p => p.isVerified);
    const data = verifiedPaths.slice(0, 5).map(p => p.decryptedValue || 0);
    while (data.length < 5) data.push(0);
    setProfitChartData(data);
  };

  const calculateStatistics = (): Statistics => {
    const totalPaths = paths.length;
    const verifiedPaths = paths.filter(p => p.isVerified).length;
    const averageRisk = paths.length > 0 ? paths.reduce((sum, p) => sum + p.publicRisk, 0) / paths.length : 0;
    const averageEfficiency = paths.length > 0 ? paths.reduce((sum, p) => sum + p.publicEfficiency, 0) / paths.length : 0;
    const potentialProfit = verifiedPaths > 0 ? paths.filter(p => p.isVerified).reduce((sum, p) => sum + (p.decryptedValue || 0), 0) : 0;
    
    return { totalPaths, verifiedPaths, averageRisk, averageEfficiency, potentialProfit };
  };

  const handleScanClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to scan paths" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please wait for FHEVM initialization to complete" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowScanModal(true);
  };

  const scanPath = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized. Please try again." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setScanning(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Scanning path with FHE encryption..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const profitValue = parseInt(newPathData.profit) || 0;
      const businessId = `path-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, profitValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newPathData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newPathData.risk) || 0,
        parseInt(newPathData.efficiency) || 0,
        newPathData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for transaction confirmation..." });
      await tx.wait();
      
      setUserHistory(prev => [...prev, `Scanned path: ${newPathData.name} at ${new Date().toLocaleTimeString()}`]);
      
      setTransactionStatus({ visible: true, status: "success", message: "Path scanned and encrypted successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadPaths();
      setShowScanModal(false);
      setNewPathData({ name: "", profit: "", risk: "", efficiency: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected by user" 
        : "Scan failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setScanning(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Please connect your wallet to decrypt data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized. Please wait for initialization to complete." 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Please connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption on-chain..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadPaths();
      
      setTransactionStatus({ visible: true, status: "success", message: "Profit decrypted and verified successfully!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data is already verified on-chain" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadPaths();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed: " + (e.message || "Unknown error") 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) return;
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available and ready" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
      }
    } catch (e) {
      console.error('Error checking availability:', e);
    }
  };

  const filteredPaths = paths.filter(path => 
    path.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    path.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const statistics = calculateStatistics();

  if (loading) return (
    <div className="loading-screen">
      <div className="matrix-spinner"></div>
      <p>Initializing Cipher Arbitrage System...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>PathCipher</h1>
          <div className="logo-subtitle">FHE Arbitrage Path Guard</div>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleCheckAvailability} 
            className="availability-btn"
          >
            Check System
          </button>
          <button 
            onClick={handleScanClick} 
            className={`scan-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet to scan" : !isInitialized ? "FHEVM initializing..." : ""}
          >
            Scan Path
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE SDK and enable encrypted arbitrage scanning
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>To perform encrypted arbitrage operations:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect your wallet using the button in the top right corner</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM will automatically initialize for Zama encryption</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Scanning</h4>
                    <p>Scan arbitrage paths with FHE encryption</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="three-column-layout">
        <div className="left-panel">
          <div className="panel-section">
            <h3>System Status</h3>
            <div className="status-grid">
              <div className="status-item">
                <div className="status-label">FHE Ready</div>
                <div className={`status-indicator ${isInitialized ? 'active' : 'inactive'}`}>
                  {isInitialized ? '✓' : '✗'}
                </div>
              </div>
              <div className="status-item">
                <div className="status-label">Wallet</div>
                <div className={`status-indicator ${isConnected ? 'active' : 'inactive'}`}>
                  {isConnected ? '✓' : '✗'}
                </div>
              </div>
              <div className="status-item">
                <div className="status-label">Network</div>
                <div className="status-indicator active">✓</div>
              </div>
              <div className="status-item">
                <div className="status-label">Contract</div>
                <div className="status-indicator active">✓</div>
              </div>
            </div>
          </div>
          
          <div className="panel-section">
            <h3>Notifications</h3>
            <div className="notifications-list">
              {notifications.map(notification => (
                <div key={notification.id} className="notification-item">
                  <div className="notification-message">{notification.message}</div>
                  <div className="notification-time">
                    {new Date(notification.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <div className="panel-section">
            <h3>User History</h3>
            <div className="history-list">
              {userHistory.length === 0 ? (
                <div className="empty-history">No history yet</div>
              ) : (
                userHistory.map((entry, index) => (
                  <div key={index} className="history-item">
                    {entry}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        
        <div className="center-panel">
          <div className="statistics-grid">
            <div className="stat-card">
              <div className="stat-icon">📈</div>
              <div className="stat-content">
                <div className="stat-value">{statistics.totalPaths}</div>
                <div className="stat-label">Total Paths</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">🔐</div>
              <div className="stat-content">
                <div className="stat-value">{statistics.verifiedPaths}</div>
                <div className="stat-label">Encrypted</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">⚡</div>
              <div className="stat-content">
                <div className="stat-value">{statistics.averageEfficiency.toFixed(1)}%</div>
                <div className="stat-label">Avg Efficiency</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon">💰</div>
              <div className="stat-content">
                <div className="stat-value">${statistics.potentialProfit}</div>
                <div className="stat-label">Potential Profit</div>
              </div>
            </div>
          </div>
          
          <div className="chart-container">
            <h3>Profit Analysis</h3>
            <div className="profit-chart">
              {profitChartData.map((value, index) => (
                <div key={index} className="chart-bar-container">
                  <div className="chart-bar-label">P{index + 1}</div>
                  <div className="chart-bar-wrapper">
                    <div 
                      className="chart-bar" 
                      style={{ height: `${Math.min(100, value / 10)}%` }}
                    >
                      <span className="bar-value">{value}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <div className="paths-section">
            <div className="section-header">
              <h3>Arbitrage Paths</h3>
              <div className="search-box">
                <input
                  type="text"
                  placeholder="Search paths..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="search-input"
                />
              </div>
            </div>
            
            <div className="paths-list">
              {filteredPaths.length === 0 ? (
                <div className="no-paths">
                  <p>No arbitrage paths found</p>
                  <button 
                    className={`scan-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                    onClick={handleScanClick}
                    title={!isConnected ? "Connect wallet to scan" : !isInitialized ? "FHEVM initializing..." : ""}
                  >
                    Scan First Path
                  </button>
                </div>
              ) : filteredPaths.map((path, index) => (
                <div 
                  className={`path-item ${selectedPath?.id === path.id ? "selected" : ""} ${path.isVerified ? "verified" : ""}`} 
                  key={index}
                  onClick={() => setSelectedPath(path)}
                >
                  <div className="path-header">
                    <div className="path-name">{path.name}</div>
                    <div className={`path-status ${path.isVerified ? 'verified' : 'encrypted'}`}>
                      {path.isVerified ? '✅ Verified' : '🔐 Encrypted'}
                    </div>
                  </div>
                  <div className="path-details">
                    <div className="path-detail">
                      <span>Risk:</span>
                      <span className="risk-value">{path.publicRisk}/10</span>
                    </div>
                    <div className="path-detail">
                      <span>Efficiency:</span>
                      <span className="efficiency-value">{path.publicEfficiency}%</span>
                    </div>
                    <div className="path-detail">
                      <span>Profit:</span>
                      <span className="profit-value">
                        {path.isVerified ? `$${path.decryptedValue}` : 'Encrypted'}
                      </span>
                    </div>
                  </div>
                  <div className="path-footer">
                    <span className="path-creator">{path.creator.substring(0, 6)}...{path.creator.substring(38)}</span>
                    <span className="path-time">
                      {new Date(path.timestamp * 1000).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        
        <div className="right-panel">
          <div className="panel-section">
            <h3>FHE Process</h3>
            <div className="fhe-process">
              <div className="process-step">
                <div className="step-number">1</div>
                <div className="step-content">
                  <h4>Path Scanning</h4>
                  <p>Scan arbitrage paths for opportunities</p>
                </div>
              </div>
              <div className="process-arrow">↓</div>
              <div className="process-step">
                <div className="step-number">2</div>
                <div className="step-content">
                  <h4>FHE Encryption</h4>
                  <p>Encrypt profit data with Zama FHE</p>
                </div>
              </div>
              <div className="process-arrow">↓</div>
              <div className="process-step">
                <div className="step-number">3</div>
                <div className="step-content">
                  <h4>On-chain Storage</h4>
                  <p>Store encrypted data on blockchain</p>
                </div>
              </div>
              <div className="process-arrow">↓</div>
              <div className="process-step">
                <div className="step-number">4</div>
                <div className="step-content">
                  <h4>Secure Decryption</h4>
                  <p>Decrypt with FHE for verification</p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="panel-section">
            <h3>Quick Actions</h3>
            <div className="action-buttons">
              <button 
                className="action-btn"
                onClick={handleCheckAvailability}
              >
                Check Contract
              </button>
              <button 
                className="action-btn"
                onClick={loadPaths}
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh Data"}
              </button>
              <button 
                className="action-btn decrypt-action"
                onClick={() => selectedPath && handleDecryptClick(selectedPath.id)}
                disabled={!selectedPath || !isConnected}
              >
                Decrypt Selected
              </button>
            </div>
          </div>
        </div>
      </div>
      
      {showScanModal && (
        <ModalScanPath 
          onSubmit={scanPath} 
          onClose={() => setShowScanModal(false)} 
          scanning={scanning} 
          pathData={newPathData} 
          setPathData={setNewPathData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedPath && (
        <PathDetailModal 
          path={selectedPath} 
          onClose={() => { 
            setSelectedPath(null);
          }} 
          isDecrypting={fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedPath.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="matrix-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalScanPath: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  scanning: boolean;
  pathData: any;
  setPathData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, scanning, pathData, setPathData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'profit') {
      const intValue = value.replace(/[^\d]/g, '');
      setPathData({ ...pathData, [name]: intValue });
    } else {
      setPathData({ ...pathData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="scan-path-modal">
        <div className="modal-header">
          <h2>Scan Arbitrage Path</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption Active</strong>
            <p>Profit data will be encrypted with Zama FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Path Name *</label>
            <input 
              type="text" 
              name="name" 
              value={pathData.name} 
              onChange={handleChange} 
              placeholder="Enter path name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Profit Value (Integer only) *</label>
            <input 
              type="number" 
              name="profit" 
              value={pathData.profit} 
              onChange={handleChange} 
              placeholder="Enter profit value..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          
          <div className="form-row">
            <div className="form-group">
              <label>Risk Level (1-10)</label>
              <input 
                type="number" 
                min="1" 
                max="10" 
                name="risk" 
                value={pathData.risk} 
                onChange={handleChange} 
                placeholder="1-10" 
              />
            </div>
            
            <div className="form-group">
              <label>Efficiency %</label>
              <input 
                type="number" 
                min="0" 
                max="100" 
                name="efficiency" 
                value={pathData.efficiency} 
                onChange={handleChange} 
                placeholder="0-100" 
              />
            </div>
          </div>
          
          <div className="form-group">
            <label>Description</label>
            <textarea 
              name="description" 
              value={pathData.description} 
              onChange={handleChange} 
              placeholder="Enter path description..." 
              rows={3}
            />
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={scanning || isEncrypting || !pathData.name || !pathData.profit} 
            className="submit-btn"
          >
            {scanning || isEncrypting ? "Encrypting and Scanning..." : "Scan Path"}
          </button>
        </div>
      </div>
    </div>
  );
};

const PathDetailModal: React.FC<{
  path: PathData;
  onClose: () => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ path, onClose, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const [localDecryptedValue, setLocalDecryptedValue] = useState<number | null>(null);

  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setLocalDecryptedValue(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="path-detail-modal">
        <div className="modal-header">
          <h2>Path Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="path-info">
            <div className="info-row">
              <span className="info-label">Path Name:</span>
              <strong className="info-value">{path.name}</strong>
            </div>
            <div className="info-row">
              <span className="info-label">Creator:</span>
              <strong className="info-value">{path.creator.substring(0, 6)}...{path.creator.substring(38)}</strong>
            </div>
            <div className="info-row">
              <span className="info-label">Created:</span>
              <strong className="info-value">{new Date(path.timestamp * 1000).toLocaleString()}</strong>
            </div>
            <div className="info-row">
              <span className="info-label">Risk Level:</span>
              <strong className="info-value">{path.publicRisk}/10</strong>
            </div>
            <div className="info-row">
              <span className="info-label">Efficiency:</span>
              <strong className="info-value">{path.publicEfficiency}%</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Profit Data</h3>
            
            <div className="data-row">
              <div className="data-label">Profit Value:</div>
              <div className="data-value">
                {path.isVerified && path.decryptedValue ? 
                  `$${path.decryptedValue} (On-chain Verified)` : 
                  localDecryptedValue !== null ? 
                  `$${localDecryptedValue} (Locally Decrypted)` : 
                  "🔒 FHE Encrypted Integer"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(path.isVerified || localDecryptedValue !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : path.isVerified ? (
                    "✅ Verified"
                  ) : localDecryptedValue !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Protection Active</strong>
                <p>Profit data is encrypted on-chain using Zama FHE. Click "Verify Decryption" to perform offline decryption and on-chain verification.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet connection required for decryption</p>
                )}
                {isConnected && !isFhevmInitialized && (
                  <p className="fhe-warning">⚠️ FHEVM initialization in progress...</p>
                )}
              </div>
            </div>
          </div>
          
          <div className="description-section">
            <h3>Description</h3>
            <p>{path.description}</p>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!path.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying on-chain..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;