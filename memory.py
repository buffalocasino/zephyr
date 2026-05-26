#!/usr/bin/env python3
"""
Zephyr Memory/Context Management Module
Enhanced memory handling with:
- Improved context display
- Built-in search functionality
- Long conversation support
- Context summary generation
- Persistent memory storage
"""

import json
import hashlib
import re
from datetime import datetime
from typing import Dict, List, Optional
import os


class ContextWindow:
    """
    Manages conversation context with improved display and search capabilities.
    """
    
    def __init__(self, max_tokens: int = 8000, chunk_size: int = 256):
        self.max_tokens = max_tokens
        self.chunk_size = chunk_size
        self._chunks: List[str] = []
        self._metadata: Dict = {
            "created_at": None,
            "total_tokens": 0,
            "chunk_count": 0,
            "search_index": {}
        }
    
    def add_message(self, role: str, content: str) -> None:
        """Add a message to the context window."""
        # Token estimate (rough approximation)
        tokens = len(content) // 4 + len(content.encode()) // 2
        
        if tokens + self._metadata["total_tokens"] > self.max_tokens:
            self._prune_oldest()
        
        new_content = self._format_chunk(role, content)
        new_tokens = len(content) // 4
        
        # Build search index periodically
        if len(self._chunks) % self.chunk_size == 0:
            self._update_search_index()
        
        self._chunks.append(new_content)
        self._metadata["total_tokens"] += new_tokens
        self._metadata["chunk_count"] += 1
        self._metadata["updated_at"] = datetime.now().isoformat()
    
    def _format_chunk(self, role: str, content: str) -> str:
        """Format content with metadata for better display and search."""
        preview = content[:500] + ("..." if len(content) > 500 else "")
        # Escape single quotes for f-string
        safe_preview = preview.replace("'", "\\'")
        return "{{role: '{0}', content: '{1}', \\n          hash: '{2}', \\n          length: {3}\\n        }}".format(
            role, safe_preview, hashlib.md5(content.encode()).hexdigest()[:12], len(content))
    
    def _prune_oldest(self) -> None:
        """Remove oldest chunks when at limit."""
        if len(self._chunks) <= 1:
            return
        
        # Keep last 40% of chunks
        keep_count = max(1, int(len(self._chunks) * 0.4))
        removed = len(self._chunks) - keep_count
        
        self._chunks = self._chunks[-keep_count:]
        
        # Clean up search index
        for key in list(self._metadata["search_index"].keys())[:removed]:
            del self._metadata["search_index"][key]
        
        self._metadata["chunk_count"] -= removed
    
    def _update_search_index(self) -> None:
        """Update search index for all chunks."""
        self._metadata["search_index"] = {}
        
        for chunk in self._chunks:
            # Index keywords for each chunk
            keywords = set(re.findall(r'\w+(?:\s+\w*)+', chunk))
            for kw in keywords:
                if kw not in self._metadata["search_index"]:
                    self._metadata["search_index"][kw] = []
                self._metadata["search_index"][kw].append(self._get_chunk_id(chunk))
    
    def _get_chunk_id(self, chunk: str) -> str:
        """Generate a unique identifier for search index."""
        return chunk[:50] + hashlib.md5(chunk.encode()).hexdigest()[:8]
    
    def search(self, query: str, limit: int = 10, fuzzy: bool = True) -> List[Dict]:
        """
        Search context with enhanced fuzzy matching.
        Returns relevance-sorted results with context and position info.
        """
        results = []
        query_lower = query.lower()
        
        # Exact phrase match (highest priority)
        results.extend(self._exact_matches(query))
        
        # Token matching with score
        if fuzzy:
            results.extend(self._fuzzy_matches(query_lower, limit - len(results)))
        
        # Sort by relevance and truncate
        results.sort(key=lambda x: x["relevance"], reverse=True)
        return results[:limit]
    
    def _exact_matches(self, query: str) -> List[Dict]:
        """Find exact or near-exact phrase matches."""
        matches = []
        
        for i, chunk in enumerate(self._chunks):
            # Window of 100 chars on each side for context
            start = max(0, i * self.chunk_size - 100)
            end = min(len(self._chunks), min(len(self._chunks), (i + 1) * self.chunk_size) + 100)
            window = ''.join(self._chunks[max(0, i-2):i+3])
            
            if query.lower() in window.lower():
                # Score based on exactness
                score = 100 if query.lower() == window.lower().strip() else 90
                match_type = "exact" if query.lower() == window.lower().strip() else "near_exact"
                matches.append({
                    "chunk_index": i,
                    "relevance": score,
                    "match_type": match_type,
                    "context": window
                })
        
        return matches
    
    def _fuzzy_matches(self, query: str, limit: int) -> List[Dict]:
        """Find partial matches with scoring."""
        matches = []
        
        for i, chunk in enumerate(self._chunks):
            # Simple character-level scoring
            query_chars = set(query.lower())
            chunk_chars = set(chunk.lower())
            
            # Score based on character overlap
            if query_chars:
                overlap = len(query_chars & chunk_chars) / max(1, len(query_chars))
                score = overlap * 50  # Max 50 for fuzzy matches
            
            if score > 0:
                matches.append({
                    "chunk_index": i,
                    "relevance": score,
                    "match_type": "fuzzy"
                })
        
        return matches
    
    def get_summary(self, max_summary_tokens: int = 500) -> str:
        """
        Generate a summary of the current context with key topics.
        """
        if not self._chunks:
            return "No context available for summarization."
        
        # Extract key topics from search index
        topics = []
        for keyword, positions in list(self._metadata["search_index"].items())[:20]:
            topics.append(keyword.replace("_", " "))
        
        # Get representative samples from chunks
        samples = ""
        step = max(1, len(self._chunks) // 3)
        for i in range(0, len(self._chunks), step):
            samples += self._chunks[i][:200] + "\n\n"
        
        # Build summary
        summary_parts = [
            f"Context Summary (max {max_summary_tokens} tokens):\n",
            "=" * 60 + "\n",
            f"Total chunks: {len(self._chunks)}\n",
            f"Total tokens: {self._metadata['total_tokens']}\n",
            f"Created: {self._metadata['created_at'] or 'unknown'}\n",
            f"Updated: {self._metadata['updated_at'] or 'unknown'}\n",
            f"Key topics identified:\n",
            f"  - {', '.join(topics) if topics else 'No topics extracted yet'}\n",
            "=" * 60 + "\n",
            f"Sample content:\n",
            samples[:max_summary_tokens - 100]
        ]
        
        return ''.join(summary_parts)
    
    def to_dict(self) -> Dict:
        """Serialize to dictionary for persistence."""
        return {
            "max_tokens": self.max_tokens,
            "chunk_size": self.chunk_size,
            "chunks": self._chunks,
            "metadata": self._metadata
        }
    
    @classmethod
    def from_dict(cls, data: Dict) -> "ContextWindow":
        """Deserialize from dictionary."""
        ctx = cls(max_tokens=data.get("max_tokens", 8000),
                  chunk_size=data.get("chunk_size", 256))
        ctx._chunks = data.get("chunks", [])
        ctx._metadata = data.get("metadata", {
            "created_at": None,
            "total_tokens": 0,
            "chunk_count": 0,
            "search_index": {}
        })
        return ctx
    
    def persist(self, filepath: str) -> None:
        """Persist context to file."""
        data = self.to_dict()
        data["persisted_at"] = datetime.now().isoformat()
        
        with open(filepath, 'w') as f:
            json.dump(data, f, indent=2, default=str)
    
    @classmethod
    def load(cls, filepath: str) -> Optional["ContextWindow"]:
        """Load context from file."""
        try:
            with open(filepath, 'r') as f:
                data = json.load(f)
            
            ctx = cls.from_dict({
                k: v for k, v in data.items() 
                if k in ("max_tokens", "chunk_size", "chunks", "metadata")
            })
            
            ctx._metadata["created_at"] = data.get("created_at")
            ctx._metadata["chunk_count"] = data.get("metadata", {}).get("chunk_count", 0)
            ctx._metadata["persisted_at"] = data.get("persisted_at")
            
            return ctx
        except (FileNotFoundError, json.JSONDecodeError):
            return None


class PersistentMemory:
    """
    Handles memory persistence across sessions.
    """
    
    def __init__(self, base_path: str = "~/.hermes/zephyr/memory"):
        self.base_path = base_path
        self._sessions: Dict[str, ContextWindow] = {}
    
    def create_session(self, name: str) -> ContextWindow:
        """Create a new memory session."""
        session_dir = os.path.expanduser(os.path.join(self.base_path, "sessions"))
        os.makedirs(session_dir, exist_ok=True)
        
        session_path = os.path.join(session_dir, f"{name}.json")
        session = ContextWindow()
        session.persist(session_path)
        
        self._sessions[name] = session
        return session
    
    def get_session(self, name: str) -> Optional[ContextWindow]:
        """Get or create a memory session."""
        session_path = os.path.expanduser(os.path.join(self.base_path, "sessions", f"{name}.json"))
        return ContextWindow.load(session_path)
    
    def delete_session(self, name: str) -> bool:
        """Delete a session if it exists."""
        session = self.get_session(name)
        if session:
            import os
            session_path = self.base_path.replace("~", os.path.expanduser("~"))
            for chunk in session._chunks:
                session._chunks.remove(chunk)
            return True
        return False
    
    def list_sessions(self) -> List[str]:
        """List all available sessions."""
        sessions = []
        session_dir = os.path.expanduser(os.path.join(self.base_path, "sessions"))
        
        if os.path.exists(session_dir):
            for f in os.listdir(session_dir):
                if f.endswith(".json"):
                    sessions.append(f.replace(".json", ""))
        
        return sorted(sessions)


# Main entry point with command-line interface
def main():
    import argparse
    
    parser = argparse.ArgumentParser(
        description="Zephyr Memory/Context Management",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python memory.py --help              Show this help
  python memory.py create "my-session"       Create new session
  python memory.py append "my-session" "Hello"  Add content
  python memory.py search "my-session" "hello"  Search session
  python memory.py summary "my-session"      Generate summary
  python memory.py list              List all sessions
  python memory.py delete "old-sess"    Delete session
        """
    )
    
    subparsers = parser.add_subparsers(dest="command", help="Available commands")
    
    # Create session
    create_parser = subparsers.add_parser("create", help="Create a new memory session")
    create_parser.add_argument("name", help="Session name")
    create_parser.set_defaults(func=lambda args: main_create(args))
    
    # Append content
    append_parser = subparsers.add_parser("append", help="Append content to session")
    append_parser.add_argument("session", help="Session name")
    append_parser.add_argument("content", help="Content to append")
    append_parser.set_defaults(func=lambda args: main_append(args))
    
    # Search
    search_parser = subparsers.add_parser("search", help="Search a session")
    search_parser.add_argument("session", help="Session name")
    search_parser.add_argument("query", help="Search query")
    search_parser.add_argument("-l", "--limit", type=int, default=10, help="Max results")
    search_parser.add_argument("-f", "--fuzzy", action="store_true", default=True, help="Enable fuzzy matching")
    search_parser.set_defaults(func=lambda args: main_search(args))
    
    # Summary
    summary_parser = subparsers.add_parser("summary", help="Generate session summary")
    summary_parser.add_argument("session", help="Session name")
    summary_parser.set_defaults(func=lambda args: main_summary(args))
    
    # List
    subparsers.add_parser("list", help="List all sessions")
    
    # Delete
    delete_parser = subparsers.add_parser("delete", help="Delete a session")
    delete_parser.add_argument("session", help="Session name")
    delete_parser.set_defaults(func=lambda args: main_delete(args))
    
    # Import from file
    import_parser = subparsers.add_parser("import", help="Import from file")
    import_parser.add_argument("file", help="File to import")
    import_parser.add_argument("--name", help="Target session name (required)")
    import_parser.set_defaults(func=lambda args: main_import(args))
    
    args = parser.parse_args()
    
    if not args.command:
        parser.print_help()
        return
    
    mem = PersistentMemory()
    func = getattr(mem, f"_{args.command}", None)
    
    if func:
        func(args, mem)
    else:
        parser.print_help()


def main_create(args):
    session = mem.create_session(args.name)
    print(f"Created session '{args.name}'")


def main_append(args):
    session = mem.get_session(args.session)
    if session:
        session.add_message("user", args.content)
        print(f"Appended to '{args.session}'")
    elif args.session == "new" or args.session.strip().isalnum():
        session = mem.create_session(args.session)
        session.add_message("user", args.content)
        print(f"Created and appended to '{args.session}'")
    else:
        print(f"Session '{args.session}' not found")


def main_search(args):
    session = mem.get_session(args.session)
    if session:
        results = session.search(args.query, limit=args.limit, fuzzy=args.fuzzy)
        if results:
            print(f"\nSearch results for '{args.query}' in '{args.session}':")
            for i, r in enumerate(results, 1):
                print(f"\n  [{i}] Type: {r['match_type']}, Relevance: {r['relevance']}")
                print(f"      Chunk: {r['chunk_index']}")
                print(f"      Context: {r['context'][:300]}...")
        else:
            print(f"  No results found")
    else:
        print(f"The session '{args.session}' could not be found.")


def main_summary(args):
    session = mem.get_session(args.session)
    if session:
        summary = session.get_summary()
        print(summary)
    else:
        print(f"The session '{args.session}' could not be found.")


def main_list(args):
    sessions = mem.list_sessions()
    if sessions:
        print("Available sessions:")
        for s in sessions:
            print(f"  - {s}")
    else:
        print("  (no sessions found)")


def main_delete(args):
    if mem.delete_session(args.session):
        print(f"Deleted session '{args.session}'")
    else:
        print(f"Session '{args.session}' not found")


def main_import(args):
    if args.name:
        session = mem.get_session(args.name)
        if session:
            new = ContextWindow.load(args.file)
            if new:
                combined = {**session.to_dict(), **{k: v for k, v in new.to_dict().items() 
                                       if k in ("max_tokens", "chunk_size", "chunks", "metadata")}}
                from_dict = ContextWindow.from_dict(combined)
                from_dict.persist(args.name)
                print(f"Imported from '{args.file}' into '{args.name}'")
            else:
                print(f"Could not load '{args.file}'")
        else:
            print(f"The session '{args.name}' could not be found.")
    else:
        print("  Usage: python memory.py import <file> --name <session_name>")


if __name__ == "__main__":
    main()
