def test_ingest_document_text(client, seed_user, auth_headers):
    response = client.post(
        "/agent/documents",
        data={"text": "Weekly lab section Friday 2pm to 4pm.", "title": "Lab syllabus"},
        headers=auth_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["chunk_count"] >= 1
    assert body["title"] == "Lab syllabus"

    listing = client.get("/agent/documents", headers=auth_headers)
    assert listing.status_code == 200
    items = listing.json()["items"]
    assert any(item["id"] == body["id"] for item in items)