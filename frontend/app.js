const contractAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3"; 
const abi = [
    "function registerLand(uint256 _surveyNumber, string memory _location, string memory _name, string memory _aadhar) public",
    "function getLand(uint256 _surveyNumber) public view returns (tuple(uint256 surveyNumber, string location, string ownerName, string aadharNumber, address owner, bool isRegistered, bool isForSale, uint256 price))",
    "function getAllSurveyNumbers() public view returns (uint256[] memory)",
    "function transferOwnership(uint256 _surveyNumber, address _newOwner) public"
];

let provider, signer, contract;

function showSection(section) {
    const sections = ['registerSection', 'searchSection', 'gallerySection'];
    const navItems = ['btn-register', 'btn-search', 'btn-gallery'];
    
    sections.forEach(s => document.getElementById(s).classList.add('hidden'));
    navItems.forEach(n => document.getElementById(n)?.classList.remove('active'));

    document.getElementById(`${section}Section`).classList.remove('hidden');
    document.getElementById(`btn-${section}`)?.classList.add('active');
    
    document.getElementById('sectionTitle').innerText = 
        section === 'register' ? "Land Registration" : 
        section === 'search' ? "Verify Records" : "All Records";

    if(section === 'gallery') loadGallery();
}

async function connectWallet() {
    if (window.ethereum) {
        try {
            provider = new ethers.providers.Web3Provider(window.ethereum);
            await provider.send("eth_requestAccounts", []);
            signer = provider.getSigner();
            contract = new ethers.Contract(contractAddress, abi, signer);
            const addr = await signer.getAddress();
            document.getElementById('accountDisplay').innerText = addr.substring(0,6) + "..." + addr.substring(38);
            document.getElementById('connectBtn').innerText = "Wallet Linked";
            document.querySelector('.pulse-dot').style.background = "#10b981";
            document.querySelector('.pulse-dot').style.boxShadow = "0 0 12px #10b981";
        } catch (error) { console.error(error); }
    } else { alert("Install MetaMask!"); }
}

async function registerLand() {
    if (!contract) return alert("Connect wallet!");
    const sn = document.getElementById('landId').value;
    const loc = document.getElementById('location').value;
    const name = document.getElementById('ownerName').value;
    const aadhar = document.getElementById('aadharNum').value;

    if(!sn || !loc || !name || !aadhar) return alert("Fill all fields");

    try {
        const tx = await contract.registerLand(sn, loc, name, aadhar);
        alert("Transaction Sent! Waiting for confirmation...");
        await tx.wait();
        alert("Land Registered Successfully!");
    } catch (error) { 
        console.error(error);
        alert("Registration failed. Survey number might exist."); 
    }
}

// --- VERIFY RECORD LOGIC ---
async function fetchLand() {
    if (!contract) return alert("Connect wallet!");
    const sn = document.getElementById('searchId').value;
    const resultArea = document.getElementById('resultArea');
    if (!sn) return alert("Enter Survey Number");

    resultArea.innerHTML = "<p>Fetching from Blockchain...</p>";

    try {
        const land = await contract.getLand(Number(sn));
        resultArea.innerHTML = `
            <div class="land-card" style="width: 100%; border-color: #6366f1;">
                <h4>Survey No: ${land.surveyNumber}</h4>
                <p>📍 Location: ${land.location}</p>
                <p>👤 Owner: ${land.ownerName}</p>
                <p>🆔 Aadhar: ${land.aadharNumber}</p>
                <p>🔗 Wallet: ${land.owner.substring(0,6)}...${land.owner.substring(38)}</p>
                
                <div style="margin-top:20px; padding-top:15px; border-top: 1px solid #30363d;">
                    <label style="display:block; margin-bottom:10px; font-size:0.8rem; color:#818cf8;">Transfer Ownership</label>
                    <input type="text" id="newOwnerAddr" placeholder="New Wallet Address (0x...)" style="margin-bottom:10px;">
                    <button class="action-btn" onclick="changeOwner(${land.surveyNumber})">Execute Transfer</button>
                </div>
            </div>`;
    } catch (e) { resultArea.innerHTML = "<p style='color:#ef4444;'>Record Not Found.</p>"; }
}


async function loadGallery() {
    const grid = document.getElementById('cardGrid');
    grid.innerHTML = "<p>Loading Blockchain Records...</p>";
    try {
        const sns = await contract.getAllSurveyNumbers();
        grid.innerHTML = "";
        for(let sn of sns) {
            const land = await contract.getLand(sn);
            grid.innerHTML += `
                <div class="land-card">
                    <h4>Survey No: ${land.surveyNumber}</h4>
                    <p>📍 ${land.location}</p>
                    <p>👤 ${land.ownerName}</p>
                    <p>🆔 Aadhar: ${land.aadharNumber}</p>
                </div>`;
        }
    } catch (e) { grid.innerHTML = "No records found."; }
}