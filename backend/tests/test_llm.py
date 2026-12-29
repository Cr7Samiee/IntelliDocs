
from rag.llm import get_llm


def test_llm():

    llm = get_llm()

    response = llm.invoke(
        "Explain Retrieval-Augmented Generation in simple terms."
    )

    print("\n===== LLM RESPONSE =====")
    print(response.content)

    assert response.content
    print("\nLLM test passed!")


if __name__ == "__main__":
    test_llm()
