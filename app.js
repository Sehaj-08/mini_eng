// ============================================================
// SEARCH ENGINE: INVERTED INDEX IMPLEMENTATION
// Data Structures Used: Arrays, Objects (Maps), Frequency Counting
// ============================================================

// ========== DATA STRUCTURES ==========
/**
 * DOCUMENTS ARRAY - Stores uploaded documents
 * Structure: Array of objects with { docId, filename, content }
 */
let documents = [];
let nextDocId = 0;

/**
 * INVERTED INDEX (Map-like Object) - Core data structure
 * Structure: { word: [{ docId, frequency }, ...], ... }
 * Key: lowercase word
 * Value: array of {docId, frequency} objects showing which documents contain the word
 */
let invertedIndex = {};

/**
 * WORD FREQUENCY COUNTER - Temporary storage for building index
 * Maps each word to its frequency across all documents
 */
let wordFrequency = {};

// ========== FILE UPLOAD & PARSING ==========

/**
 * Initialize file upload handlers
 * Sets up drag-and-drop and file input listeners
 */
function initFileUpload() {
    const uploadArea = document.getElementById('uploadArea');
    const fileInput = document.getElementById('fileInput');
    const uploadBtn = document.getElementById('uploadBtn');

    // Click to select files
    uploadBtn.addEventListener('click', () => fileInput.click());

    // File input change event
    fileInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
        fileInput.value = ''; // Reset input
    });

    // Drag and drop events
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });

    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });

    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });
}

/**
 * Process uploaded files using FileReader API
 * @param {FileList} files - Files to process
 */
function handleFiles(files) {
    if (files.length === 0) return;

    let processedCount = 0;
    const statusDiv = document.getElementById('uploadStatus');

    Array.from(files).forEach((file) => {
        // Validate file type
        if (!file.name.endsWith('.txt')) {
            showStatus(`❌ Skipped: ${file.name} - only .txt files allowed`, 'error');
            return;
        }

        // Read file using FileReader API
        const reader = new FileReader();
        reader.onload = (e) => {
            const content = e.target.result;

            // Add document to our documents array
            const docId = nextDocId++;
            documents.push({
                docId,
                filename: file.name,
                content: content
            });

            // Build inverted index for this document
            buildIndexForDocument(docId, content);
            processedCount++;
        };

        reader.onerror = () => {
            showStatus(`❌ Error reading ${file.name}`, 'error');
        };

        reader.readAsText(file);
    });

    // Show success message after all files are processed
    setTimeout(() => {
        if (processedCount > 0) {
            showStatus(
                `✓ Successfully uploaded ${processedCount} document(s)! Index built with ${Object.keys(invertedIndex).length} unique words.`,
                'success'
            );
            updateDocumentsList();
            updateIndexStats();
        }
    }, 100);
}

/**
 * Show upload status message
 * @param {string} message - Status message
 * @param {string} type - 'success' or 'error'
 */
function showStatus(message, type) {
    const statusDiv = document.getElementById('uploadStatus');
    statusDiv.textContent = message;
    statusDiv.className = `upload-status show ${type}`;
    setTimeout(() => {
        statusDiv.classList.remove('show');
    }, 3000);
}

// ========== INVERTED INDEX BUILDING ==========

/**
 * BUILD INVERTED INDEX
 * This is the core data structure for the search engine.
 * 
 * Process:
 * 1. Tokenize document content into words
 * 2. Convert to lowercase
 * 3. Remove punctuation and special characters
 * 4. Count frequency of each word in the document
 * 5. Add to inverted index: word -> [{docId, frequency}]
 * 
 * @param {number} docId - Document ID
 * @param {string} content - Document content
 */
function buildIndexForDocument(docId, content) {
    // STEP 1: Tokenize - split content into words
    // Remove punctuation and split by whitespace
    const tokens = tokenize(content);

    // STEP 2: Count word frequencies in this document
    // Using a frequency map: word -> count
    const localFrequency = {};

    tokens.forEach((word) => {
        if (word.length > 0) {
            localFrequency[word] = (localFrequency[word] || 0) + 1;
            // Also track global frequency for statistics
            wordFrequency[word] = (wordFrequency[word] || 0) + 1;
        }
    });

    // STEP 3: Build inverted index entries
    // For each unique word in this document, add to the index
    Object.entries(localFrequency).forEach(([word, frequency]) => {
        if (!invertedIndex[word]) {
            invertedIndex[word] = []; // Create entry if doesn't exist
        }
        // Add this document to the word's posting list
        invertedIndex[word].push({
            docId: docId,
            frequency: frequency
        });
    });
}

/**
 * TOKENIZE - Extract words from text
 * Removes punctuation and converts to lowercase
 * 
 * @param {string} text - Text to tokenize
 * @returns {Array} Array of lowercase words
 */
function tokenize(text) {
    // Convert to lowercase
    text = text.toLowerCase();

    // Split by non-alphanumeric characters (punctuation, spaces, etc.)
    const tokens = text.match(/\b\w+\b/g) || [];

    return tokens;
}

// ========== SEARCH FUNCTIONALITY ==========

/**
 * Execute search query
 * Supports:
 * - Single word: returns all documents containing that word
 * - Multiple words (AND): returns documents containing ALL words
 */
function performSearch() {
    const query = document.getElementById('searchInput').value.trim();

    // Clear previous results
    const resultsDiv = document.getElementById('searchResults');
    const statsDiv = document.getElementById('resultStats');

    if (!query) {
        resultsDiv.innerHTML = '<p class="empty-state">Enter a search query</p>';
        statsDiv.classList.remove('show');
        return;
    }

    if (documents.length === 0) {
        resultsDiv.innerHTML = '<p class="empty-state">No documents uploaded. Upload documents first.</p>';
        statsDiv.classList.remove('show');
        return;
    }

    // Tokenize the query
    const queryWords = tokenize(query);

    let results = [];

    if (queryWords.length === 1) {
        // SINGLE WORD SEARCH
        results = searchSingleWord(queryWords[0]);
    } else if (queryWords.length > 1) {
        // MULTI-WORD AND SEARCH
        // Find documents that contain ALL query words
        results = searchAndQuery(queryWords);
    }

    // SORT RESULTS BY RELEVANCE SCORE
    // Higher score = more relevant (more frequent words)
    results.sort((a, b) => b.score - a.score);

    // Display results
    displayResults(results, queryWords);
}

/**
 * SINGLE WORD SEARCH
 * Look up word in inverted index
 * 
 * @param {string} word - Word to search
 * @returns {Array} Array of result objects with {docId, score, frequencies}
 */
function searchSingleWord(word) {
    const results = [];

    // Look up word in inverted index
    if (invertedIndex[word]) {
        // For each document containing this word
        invertedIndex[word].forEach((posting) => {
            const doc = documents.find(d => d.docId === posting.docId);
            if (doc) {
                results.push({
                    docId: posting.docId,
                    filename: doc.filename,
                    content: doc.content,
                    score: posting.frequency, // Relevance = word frequency
                    matchedWords: [word],
                    frequencies: { [word]: posting.frequency }
                });
            }
        });
    }

    return results;
}

/**
 * MULTI-WORD AND SEARCH
 * Find documents containing ALL query words
 * Rank by combined frequency (TF score)
 * 
 * Algorithm:
 * 1. For each query word, get all documents containing it
 * 2. Find intersection of all document sets
 * 3. Calculate combined score = sum of frequencies
 * 4. Return ranked results
 * 
 * @param {Array} queryWords - Array of words to search
 * @returns {Array} Array of result objects
 */
function searchAndQuery(queryWords) {
    const results = [];
    const docScores = {}; // {docId: {score, frequencies}}

    // For each query word, look it up in index
    queryWords.forEach((word) => {
        if (invertedIndex[word]) {
            // For each document containing this word
            invertedIndex[word].forEach((posting) => {
                const docId = posting.docId;

                // Initialize doc entry if not exists
                if (!docScores[docId]) {
                    docScores[docId] = {
                        score: 0,
                        frequencies: {},
                        wordCount: 0
                    };
                }

                // Accumulate score (frequency of this word in this doc)
                docScores[docId].score += posting.frequency;
                docScores[docId].frequencies[word] = posting.frequency;
                docScores[docId].wordCount += 1;
            });
        }
    });

    // Filter: only include documents with ALL query words
    Object.entries(docScores).forEach(([docIdStr, data]) => {
        const docId = parseInt(docIdStr);
        // Check if document has all query words
        if (data.wordCount === queryWords.length) {
            const doc = documents.find(d => d.docId === docId);
            if (doc) {
                results.push({
                    docId: docId,
                    filename: doc.filename,
                    content: doc.content,
                    score: data.score,
                    matchedWords: queryWords,
                    frequencies: data.frequencies
                });
            }
        }
    });

    return results;
}

/**
 * DISPLAY SEARCH RESULTS
 * Render results as cards with:
 * - Document title and ID
 * - Relevance score
 * - Content snippet with highlighted keyword
 * 
 * @param {Array} results - Search results
 * @param {Array} queryWords - Original query words for highlighting
 */
function displayResults(results, queryWords) {
    const resultsDiv = document.getElementById('searchResults');
    const statsDiv = document.getElementById('resultStats');

    if (results.length === 0) {
        resultsDiv.innerHTML = '<p class="empty-state">No documents found matching your search.</p>';
        statsDiv.classList.remove('show');
        return;
    }

    // Show statistics
    statsDiv.textContent = `Found ${results.length} document(s) for "${queryWords.join(' ')}".`;
    statsDiv.classList.add('show');

    // Build result HTML
    let resultsHTML = '';

    results.forEach((result) => {
        // Extract content snippet around matched word
        const snippet = generateSnippet(result.content, queryWords);

        // Build frequency display
        const freqText = Object.entries(result.frequencies)
            .map(([word, freq]) => `${word}: ${freq}`)
            .join(', ');

        resultsHTML += `
            <div class="result-card">
                <div class="result-header">
                    <div>
                        <div class="result-title">📄 ${result.filename}</div>
                        <div class="result-meta">
                            <span>📍 Doc ID: ${result.docId}</span>
                            <span>📊 Frequencies: ${freqText}</span>
                        </div>
                    </div>
                    <div class="result-score">${result.score} pts</div>
                </div>
                <div class="result-snippet">
                    "${snippet}"
                </div>
            </div>
        `;
    });

    resultsDiv.innerHTML = resultsHTML;
}

/**
 * GENERATE CONTENT SNIPPET
 * Extract a snippet from document showing keyword in context
 * Highlights the matched word with background color
 * 
 * @param {string} content - Document content
 * @param {Array} keywords - Words to highlight
 * @returns {string} HTML snippet with highlighted keywords
 */
function generateSnippet(content, keywords) {
    let snippet = content.substring(0, 200); // First 200 characters

    // Add ellipsis if content is longer
    if (content.length > 200) {
        snippet += '...';
    }

    // Highlight each keyword in the snippet
    keywords.forEach((keyword) => {
        const regex = new RegExp(`\\b(${keyword})\\b`, 'gi');
        snippet = snippet.replace(
            regex,
            `<span class="snippet-highlight">$1</span>`
        );
    });

    return snippet;
}

// ========== UI UPDATES ==========

/**
 * UPDATE DOCUMENTS LIST
 * Display all uploaded documents with their IDs
 */
function updateDocumentsList() {
    const docsList = document.getElementById('documentsList');

    if (documents.length === 0) {
        docsList.innerHTML = '<p class="empty-state">No documents uploaded yet.</p>';
        return;
    }

    let docHTML = '';

    documents.forEach((doc) => {
        docHTML += `
            <div class="document-item">
                <div class="document-info">
                    <div class="document-name">${doc.filename}</div>
                    <div class="document-id">ID: ${doc.docId} • ${doc.content.length} chars</div>
                </div>
                <div class="document-actions">
                    <button class="btn btn-danger btn-small" onclick="deleteDocument(${doc.docId})">Delete</button>
                </div>
            </div>
        `;
    });

    docsList.innerHTML = docHTML;
}

/**
 * DELETE DOCUMENT
 * Remove document from system and rebuild index
 * 
 * @param {number} docId - ID of document to delete
 */
function deleteDocument(docId) {
    // Remove from documents array
    documents = documents.filter(d => d.docId !== docId);

    // Rebuild entire index from scratch
    invertedIndex = {};
    wordFrequency = {};

    documents.forEach((doc) => {
        buildIndexForDocument(doc.docId, doc.content);
    });

    updateDocumentsList();
    updateIndexStats();

    // Clear search results
    document.getElementById('searchResults').innerHTML = 
        '<p class="empty-state">No search yet. Upload documents and search to see results here.</p>';
    document.getElementById('resultStats').classList.remove('show');
}

/**
 * UPDATE INDEX STATISTICS
 * Display real-time statistics about the index
 * - Number of documents
 * - Total words indexed
 * - Unique words in index
 */
function updateIndexStats() {
    const totalWords = Object.values(wordFrequency).reduce((sum, freq) => sum + freq, 0);
    const uniqueWords = Object.keys(invertedIndex).length;

    document.getElementById('statDocs').textContent = documents.length;
    document.getElementById('statWords').textContent = totalWords;
    document.getElementById('statUnique').textContent = uniqueWords;
}

/**
 * CLEAR ALL DOCUMENTS
 * Reset the entire search engine
 */
function clearAllDocuments() {
    if (documents.length === 0) {
        showStatus('No documents to clear.', 'error');
        return;
    }

    if (confirm('Are you sure? This will delete all uploaded documents.')) {
        documents = [];
        nextDocId = 0;
        invertedIndex = {};
        wordFrequency = {};

        updateDocumentsList();
        updateIndexStats();

        document.getElementById('searchResults').innerHTML = 
            '<p class="empty-state">No search yet. Upload documents and search to see results here.</p>';
        document.getElementById('resultStats').classList.remove('show');
        document.getElementById('searchInput').value = '';

        showStatus('✓ All documents cleared!', 'success');
    }
}

// ========== EVENT LISTENERS ==========

document.addEventListener('DOMContentLoaded', () => {
    // Initialize file upload handlers
    initFileUpload();

    // Search button
    document.getElementById('searchBtn').addEventListener('click', performSearch);

    // Clear button
    document.getElementById('clearBtn').addEventListener('click', clearAllDocuments);

    // Search on Enter key
    document.getElementById('searchInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            performSearch();
        }
    });

    // Update stats on page load
    updateIndexStats();
});
