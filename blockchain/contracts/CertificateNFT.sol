// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract CertificateNFT is ERC721, ERC721URIStorage, Ownable {
    uint256 private _nextTokenId = 1;

    struct CertificateData {
        string cid;
        uint64 issuedAt;
        bool revoked;
    }

    mapping(uint256 => CertificateData) private _certificates;

    event CertificateIssued(
        uint256 indexed tokenId,
        address indexed recipient,
        string cid,
        string tokenURI,
        uint64 issuedAt
    );

    event CertificateRevoked(uint256 indexed tokenId, uint64 revokedAt);

    constructor(address initialOwner)
        ERC721("VerifiedCertificate", "VCERT")
        Ownable(initialOwner)
    {}

    function mintCertificate(
        address recipient,
        string calldata cid
    ) external onlyOwner returns (uint256) {
        require(recipient != address(0), "Invalid recipient address");
        require(bytes(cid).length > 0, "CID required");

        uint256 tokenId = _nextTokenId++;
        string memory uri = _formatIpfsUri(cid);

        _safeMint(recipient, tokenId);
        _setTokenURI(tokenId, uri);

        uint64 timestamp = uint64(block.timestamp);
        _certificates[tokenId] = CertificateData({
            cid: cid,
            issuedAt: timestamp,
            revoked: false
        });

        emit CertificateIssued(tokenId, recipient, cid, uri, timestamp);
        return tokenId;
    }

    function revokeCertificate(uint256 tokenId) external onlyOwner {
        _requireOwned(tokenId);
        CertificateData storage cert = _certificates[tokenId];
        require(!cert.revoked, "Already revoked");

        cert.revoked = true;
        emit CertificateRevoked(tokenId, uint64(block.timestamp));
    }

    function getCertificate(uint256 tokenId)
        external
        view
        returns (
            address currentOwner,
            string memory cid,
            uint64 issuedAt,
            bool revoked,
            string memory uri
        )
    {
        currentOwner = _requireOwned(tokenId);
        CertificateData memory cert = _certificates[tokenId];
        return (
            currentOwner,
            cert.cid,
            cert.issuedAt,
            cert.revoked,
            tokenURI(tokenId)
        );
    }

    function verifyCid(uint256 tokenId, string calldata candidateCid)
        external
        view
        returns (bool isValid)
    {
        _requireOwned(tokenId);
        CertificateData memory cert = _certificates[tokenId];
        return (
            !cert.revoked &&
            keccak256(bytes(cert.cid)) == keccak256(bytes(candidateCid))
        );
    }

    function _formatIpfsUri(string calldata cid) internal pure returns (string memory) {
        bytes memory b = bytes(cid);
        if (
            b.length >= 7 &&
            b[0] == "i" &&
            b[1] == "p" &&
            b[2] == "f" &&
            b[3] == "s" &&
            b[4] == ":" &&
            b[5] == "/" &&
            b[6] == "/"
        ) {
            return cid;
        }
        return string.concat("ipfs://", cid);
    }

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}