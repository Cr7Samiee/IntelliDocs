from rag.flashcard_generator import generate_flashcards
from services.supabase_client import supabase

DOCUMENT_ID = "24f46d59-1e7d-4eba-86c2-03a4cb9cdc6b"

response = (
    supabase.table("document_chunks")
    .select("chunk_index, content")
    .eq("document_id", DOCUMENT_ID)
    .order("chunk_index")
    .execute()
)

chunks = response.data or []

print(f"Retrieved chunks: {len(chunks)}")

if not chunks:
    raise RuntimeError("No document chunks found.")

result = generate_flashcards(
    chunks=chunks,
    count=5,
    model_id="qwen3:4b",
)

print("\n========== FLASHCARD GENERATION RESULT ==========")
print(f"Model: {result['model']}")
print(f"Total chunks: {result['total_chunks']}")
print(f"Total cards: {result['total_cards']}")

for index, card in enumerate(result["cards"], start=1):
    print(f"\n--- CARD {index} ---")
    print(f"Front: {card['front']}")
    print(f"Back: {card['back']}")
    print(f"Explanation: {card['explanation']}")
    print(f"Evidence: {card['evidence']}")
    print(f"Source chunk: {card['source_chunk_index']}")
