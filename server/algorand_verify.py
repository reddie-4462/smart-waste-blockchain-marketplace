"""
Isolated Algorand Testnet payment verification using py-algorand-sdk.
Used only for /verify-payment flow. No impact on bidding, auth, or other modules.
"""
from typing import Tuple, Optional

AGGREGATOR_WALLET = "3MMTLWC3UNNNX73E3OJQQ47SFSFTF3UYUDVAYE2WSQVW6Z7ENZHOAG72VA"
ALGORAND_TESTNET_INDEXER = "https://testnet-idx.algonode.cloud"
ALGORAND_TESTNET_ALGOD = "https://testnet-api.algonode.cloud"


def verify_algorand_payment(
    tx_id: str,
    expected_micro_algos: int,
) -> Tuple[bool, str, Optional[str]]:
    """
    Verify an Algorand payment on Testnet. Sender is read from the transaction.
    Returns (success: bool, error_message: str, sender_address: Optional[str]).
    """
    try:
        from algosdk.v2client import indexer
    except ImportError:
        return False, "py-algorand-sdk not installed", None

    # Strip whitespace and control characters so they don't end up in the indexer URL
    tx_id = (tx_id or "").strip().replace("\n", "").replace("\r", "").replace("\t", "").replace(" ", "")

    if not tx_id:
        return False, "Missing transaction ID", None

    try:
        idx = indexer.IndexerClient("", ALGORAND_TESTNET_INDEXER)
        tx_info = idx.transaction(tx_id)
    except Exception as e:
        return False, f"Failed to fetch transaction: {str(e)}", None

    if not tx_info or "transaction" not in tx_info:
        return False, "Transaction not found", None

    txn = tx_info.get("transaction", {})
    tx_type = txn.get("tx-type")
    if tx_type != "pay":
        # Not a normal ALGO payment transaction
        return False, "Not a valid ALGO payment transaction", None

    # Receiver and amount for a normal ALGO payment transaction
    try:
        payment = tx_info["transaction"]["payment-transaction"]
        receiver = payment.get("receiver") or ""
    except Exception:
        return False, "Not a valid ALGO payment transaction", None

    # Debug information to help diagnose mismatches
    print("Actual receiver from blockchain:", receiver)
    print("Expected aggregator wallet:", AGGREGATOR_WALLET)

    if receiver != AGGREGATOR_WALLET:
        return False, "Receiver does not match aggregator wallet", None

    # Amount (microAlgos)
    amount = payment.get("amount", 0)
    if amount != expected_micro_algos:
        return False, f"Amount mismatch: expected {expected_micro_algos} microAlgos, got {amount}", None

    # Confirmed
    confirmed_round = txn.get("confirmed-round", 0)
    if not confirmed_round:
        return False, "Transaction not confirmed", None

    tx_sender = txn.get("sender") or ""
    return True, "", tx_sender
