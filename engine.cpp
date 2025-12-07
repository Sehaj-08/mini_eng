#include <iostream>
#include <string>
#include <vector>
#include <unordered_map>
#include <sstream>
#include <fstream>
#include <algorithm>
#include <cctype>
#include <limits>

using namespace std;

// ---------- Type aliases ----------
using DocID = int;
using Posting = pair<DocID, int>; // (docId, frequency)

// ---------- Global data structures ----------

// Store documents
vector<string> docTitles;   // docID -> title
vector<string> docContents; // docID -> content

// Inverted index: word -> list of (docId, freq)
unordered_map<string, vector<Posting>> invertedIndex;

// ---------- Helpers ----------

string toLower(const string &s) {
    string result;
    result.reserve(s.size());
    for (unsigned char c : s) {
        result.push_back(static_cast<char>(tolower(c)));
    }
    return result;
}

bool isSeparator(char c) {
    return !isalnum(static_cast<unsigned char>(c));
}

vector<string> tokenize(const string &text) {
    vector<string> tokens;
    string current;

    for (char c : text) {
        if (isSeparator(c)) {
            if (!current.empty()) {
                tokens.push_back(toLower(current));
                current.clear();
            }
        } else {
            current.push_back(c);
        }
    }
    if (!current.empty()) {
        tokens.push_back(toLower(current));
    }

    return tokens;
}

// Add a single document's words to index
void addDocumentToIndex(DocID docId, const string &content) {
    vector<string> words = tokenize(content);
    unordered_map<string, int> freq;

    for (const string &w : words) {
        if (!w.empty()) {
            freq[w]++;
        }
    }

    for (const auto &entry : freq) {
        const string &word = entry.first;
        int count = entry.second;
        invertedIndex[word].push_back({docId, count});
    }
}

// Rebuild whole index (if needed)
void rebuildIndex() {
    invertedIndex.clear();
    for (DocID id = 0; id < (DocID)docContents.size(); ++id) {
        addDocumentToIndex(id, docContents[id]);
    }

    // sort postings by docId (optional but clean)
    for (auto &entry : invertedIndex) {
        auto &postings = entry.second;
        sort(postings.begin(), postings.end(),
             [](const Posting &a, const Posting &b) {
                 return a.first < b.first;
             });
    }
}

void deleteDocument() {
    cout << "\nEnter document ID to delete: ";
    int id;
    if (!(cin >> id)) {
        cin.clear();
        cin.ignore(10000, '\n');
        cout << "Invalid input.\n\n";
        return;
    }
    cin.ignore(10000, '\n');

    if (id < 0 || id >= (int)docTitles.size()) {
        cout << "Invalid document ID.\n\n";
        return;
    }

    // Remove from vectors
    docTitles.erase(docTitles.begin() + id);
    docContents.erase(docContents.begin() + id);

    cout << "Document deleted successfully.\n";

    // Rebuild the index since docIDs changed
    rebuildIndex();
    cout << "Index updated.\n\n";
}


vector<Posting> searchSingleWord(const string &wordRaw) {
    string word = toLower(wordRaw);
    auto it = invertedIndex.find(word);
    if (it == invertedIndex.end()) return {};
    return it->second;
}

vector<Posting> searchAndQuery(const vector<string> &queryWordsRaw) {
    vector<string> queryWords;
    for (const string &w : queryWordsRaw) {
        if (!w.empty()) queryWords.push_back(toLower(w));
    }
    if (queryWords.empty()) return {};

    unordered_map<DocID, pair<int,int>> docScores;
    int numQueryWords = (int)queryWords.size();

    for (const string &w : queryWords) {
        auto it = invertedIndex.find(w);
        if (it == invertedIndex.end()) {
            // one word not found => AND query fails
            return {};
        }
        const vector<Posting> &postings = it->second;
        for (const Posting &p : postings) {
            DocID d = p.first;
            int freq = p.second;
            auto &entry = docScores[d];
            entry.first  += freq; // total score
            entry.second += 1;    // how many words matched
        }
    }

    vector<Posting> results;
    for (const auto &entry : docScores) {
        DocID d = entry.first;
        int totalScore = entry.second.first;
        int wordsMatched = entry.second.second;
        if (wordsMatched == numQueryWords) {
            results.push_back({d, totalScore});
        }
    }

    sort(results.begin(), results.end(),
         [](const Posting &a, const Posting &b) {
             if (a.second != b.second) return a.second > b.second;
             return a.first < b.first;
         });

    return results;
}

vector<string> splitQuery(const string &query) {
    vector<string> words;
    stringstream ss(query);
    string w;
    while (ss >> w) words.push_back(w);
    return words;
}

void printResults(const vector<Posting> &results) {
    if (results.empty()) {
        cout << "\nNo results found.\n\n";
        return;
    }
    cout << "\nFound " << results.size() << " result(s):\n";
    for (const Posting &p : results) {
        DocID id = p.first;
        int score = p.second;
        cout << "  -> [" << id << "] " << docTitles[id]
             << "  (score: " << score << ")\n";
    }
    cout << "\n";
}

// ---------- UI functions ----------

void addDocumentInteractive() {
    cout << "\n=== Upload Document ===\n";
    cout << "Enter the full file path to your document: ";
    string filePath;
    getline(cin, filePath);

    // Trim whitespace from path
    size_t start = filePath.find_first_not_of(" \t\r\n");
    size_t end = filePath.find_last_not_of(" \t\r\n");
    if (start != string::npos) {
        filePath = filePath.substr(start, end - start + 1);
    }

    // Remove surrounding quotes if present (in case user adds them)
    if (filePath.length() >= 2 && filePath.front() == '"' && filePath.back() == '"') {
        filePath = filePath.substr(1, filePath.length() - 2);
    }

    cout << "Attempting to open: '" << filePath << "'\n";

    // Try to open and read the file
    ifstream file(filePath);
    if (!file.is_open()) {
        cout << "Error: Could not open file.\n";
        cout << "Reasons to check:\n";
        cout << "  • Path does not exist\n";
        cout << "  • File is locked by another program\n";
        cout << "  • Permission denied\n";
        cout << "  • Typo in the path\n\n";
        return;
    }

    // Read entire file content
    stringstream buffer;
    buffer << file.rdbuf();
    string content = buffer.str();
    file.close();

    if (content.empty()) {
        cout << "Warning: File is empty, but indexed anyway.\n\n";
    }

    // Extract filename from path for title
    size_t lastSlash = filePath.find_last_of("/\\");
    string title = (lastSlash != string::npos) ? filePath.substr(lastSlash + 1) : filePath;

    DocID id = (DocID)docTitles.size();
    docTitles.push_back(title);
    docContents.push_back(content);

    // Update index immediately for this doc
    addDocumentToIndex(id, content);

    cout << "✓ Document '" << title << "' uploaded and indexed with ID " << id << ".\n";
    cout << "  File size: " << content.length() << " characters\n\n";
}

void listDocuments() {
    cout << "\n=== Documents ===\n";
    if (docTitles.empty()) {
        cout << "No documents added yet.\n\n";
        return;
    }
    for (DocID id = 0; id < (DocID)docTitles.size(); ++id) {
        cout << "[" << id << "] " << docTitles[id] << "\n";
    }
    cout << "\n";
}

void showDocumentContent() {
    cout << "\nEnter document ID to view: ";
    int id;
    if (!(cin >> id)) {
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
        cout << "Invalid input.\n\n";
        return;
    }
    cin.ignore(numeric_limits<streamsize>::max(), '\n'); // clear leftover newline

    if (id < 0 || id >= (int)docTitles.size()) {
        cout << "Invalid document ID.\n\n";
        return;
    }

    cout << "\n=== Document " << id << " ===\n";
    cout << "Title: " << docTitles[id] << "\n";
    cout << "Content:\n" << docContents[id] << "\n\n";
}

void searchInteractive() {
    if (docTitles.empty()) {
        cout << "\nNo documents in the system. Add some first.\n\n";
        return;
    }

    cout << "\n=== Search ===\n";
    cout << "Enter your query (single or multiple words):\n> ";
    string query;
    getline(cin, query);

    vector<string> qWords = splitQuery(query);
    if (qWords.empty()) {
        cout << "Empty query.\n\n";
        return;
    }

    vector<Posting> results;
    if (qWords.size() == 1) {
        results = searchSingleWord(qWords[0]);
    } else {
        results = searchAndQuery(qWords);
    }

    printResults(results);
}

// ---------- Main menu ----------

void printMenu() {
    cout << "==============================\n";
    cout << " Mini Search Engine (C++)\n";
    cout << "==============================\n";
    cout << "1) Upload document from PC\n";
    cout << "2) List documents\n";
    cout << "3) Search\n";
    cout << "4) View document content\n";
    cout << "5) Rebuild index\n";
    cout << "6) Delete document\n";
    cout << "0) Exit\n";
    cout << "Choose an option: " << flush;
}

int main() {
    while (true) {
        printMenu();
        int choice;
        if (!(cin >> choice)) {
            cin.clear();
            cin.ignore(numeric_limits<streamsize>::max(), '\n');
            cout << "\nInvalid input.\n\n";
            continue;
        }
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); // remove newline

        switch (choice) {
            case 1:
                addDocumentInteractive();
                break;
            case 2:
                listDocuments();
                break;
            case 3:
                searchInteractive();
                break;
            case 4:
                showDocumentContent();
                break;
            case 5:
                cout << "\nRebuilding index from all documents...\n";
                rebuildIndex();
                cout << "Done.\n\n";
                break;
            case 6:
                deleteDocument();
                break;

            case 0:
                cout << "\nGoodbye!\n";
                return 0;
            default:
                cout << "\nUnknown option.\n\n";
        }
    }
}
