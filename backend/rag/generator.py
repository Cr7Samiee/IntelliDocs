
from rag.llm import get_llm


def generate_answer(question: str, context: str) -> str:
    """
    Generate an answer using the user's question
    and retrieved document context.
    """

    llm = get_llm()

    prompt = f"""
    You are an AI document assistant.

    Answer the question using ONLY the provided context.

    If the answer is not available in the context,
    say that the information is not available
    in the uploaded document.

    Context:
    {context}

    Question:
    {question}

    Answer:
    """

    response = llm.invoke(prompt)

    return response.content
