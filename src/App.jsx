import { useEffect, useMemo, useState } from "react";

function parseJwt(token) {
  try {
    const base64Payload = token.split(".")[1];
    const payload = JSON.parse(atob(base64Payload));
    return payload;
  } catch {
    return null;
  }
}

function formatDate(date) {
  try {
    return new Date(date).toLocaleString();
  } catch {
    return date;
  }
}

function statusClass(status) {
  switch (status) {
    case "ACCEPTED":
      return "badge success";
    case "INIT":
      return "badge info";
    case "CANCEL-ADMIN":
    case "CANCEL-USER":
      return "badge danger";
    case "CLOSE-NO-AVAILABLE-BOOK":
      return "badge warning";
    default:
      return "badge";
  }
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [user, setUser] = useState(token ? parseJwt(token) : null);
  const [activePage, setActivePage] = useState("books");

  const [loginEmail, setLoginEmail] = useState("admin@test.com");
  const [loginPassword, setLoginPassword] = useState("admin123");
  const [loginError, setLoginError] = useState("");

  const [books, setBooks] = useState([]);
  const [borrowRequests, setBorrowRequests] = useState([]);

  const [searchTitle, setSearchTitle] = useState("");
  const [searchAuthor, setSearchAuthor] = useState("");

  const [bookForm, setBookForm] = useState({
    title: "",
    author: "",
    quantity: "",
    location: "",
  });

  const [editingBookId, setEditingBookId] = useState("");

  const [loadingBooks, setLoadingBooks] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [message, setMessage] = useState("");

  const isAdmin = user?.role === "ADMIN";
  const isUser = user?.role === "USER";

  const authHeaders = useMemo(() => {
    if (!token) return {};
    return {
      Authorization: `Bearer ${token}`,
    };
  }, [token]);

  useEffect(() => {
    if (token) {
      localStorage.setItem("token", token);
      const payload = parseJwt(token);
      setUser(payload);
    } else {
      localStorage.removeItem("token");
      setUser(null);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchBooks();
      fetchBorrowRequests();
    }
  }, [token]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError("");
    setMessage("");

    try {
      const res = await fetch("/api/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setLoginError(data.error || data.message || "Login failed");
        return;
      }

      setToken(data.token);
      setMessage("Login successful");
      setActivePage("books");
    } catch {
      setLoginError("Cannot connect to server");
    }
  }

  function logout() {
    setToken("");
    setUser(null);
    setBooks([]);
    setBorrowRequests([]);
    setMessage("Logged out");
  }

  async function fetchBooks() {
    if (!token) return;

    setLoadingBooks(true);
    try {
      const query = new URLSearchParams();
      if (searchTitle.trim()) query.append("title", searchTitle.trim());
      if (searchAuthor.trim()) query.append("author", searchAuthor.trim());

      const res = await fetch(`/api/book?${query.toString()}`, {
        headers: authHeaders,
      });

      const data = await res.json();

      if (res.ok) {
        setBooks(Array.isArray(data) ? data : []);
      } else {
        setMessage(data.error || "Failed to load books");
      }
    } catch {
      setMessage("Failed to load books");
    } finally {
      setLoadingBooks(false);
    }
  }

  async function fetchBorrowRequests() {
    if (!token) return;

    setLoadingRequests(true);
    try {
      const res = await fetch("/api/borrow", {
        headers: authHeaders,
      });
      const data = await res.json();

      if (res.ok) {
        setBorrowRequests(Array.isArray(data) ? data : []);
      } else {
        setMessage(data.error || "Failed to load borrow requests");
      }
    } catch {
      setMessage("Failed to load borrow requests");
    } finally {
      setLoadingRequests(false);
    }
  }

  function handleBookFormChange(e) {
    setBookForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  }

  function resetBookForm() {
    setBookForm({
      title: "",
      author: "",
      quantity: "",
      location: "",
    });
    setEditingBookId("");
  }

  async function submitBook(e) {
    e.preventDefault();
    setMessage("");

    const payload = {
      title: bookForm.title,
      author: bookForm.author,
      quantity: Number(bookForm.quantity),
      location: bookForm.location,
    };

    try {
      const url = editingBookId ? `/api/book/${editingBookId}` : "/api/book";
      const method = editingBookId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "Book action failed");
        return;
      }

      setMessage(editingBookId ? "Book updated" : "Book created");
      resetBookForm();
      fetchBooks();
    } catch {
      setMessage("Book action failed");
    }
  }

  function startEdit(book) {
    setEditingBookId(book._id);
    setBookForm({
      title: book.title || "",
      author: book.author || "",
      quantity: book.quantity || "",
      location: book.location || "",
    });
    setActivePage("manage");
  }

  async function softDeleteBook(id) {
    const ok = window.confirm("Are you sure you want to soft delete this book?");
    if (!ok) return;

    try {
      const res = await fetch(`/api/book/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "Delete failed");
        return;
      }

      setMessage("Book soft deleted");
      fetchBooks();
    } catch {
      setMessage("Delete failed");
    }
  }

  async function borrowBook(bookId) {
    const targetDate = prompt("Enter target date (YYYY-MM-DD)", "2026-04-01");
    if (!targetDate) return;

    try {
      const res = await fetch("/api/borrow", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          bookId,
          targetDate,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "Borrow request failed");
        return;
      }

      setMessage("Borrow request submitted");
      fetchBorrowRequests();
    } catch {
      setMessage("Borrow request failed");
    }
  }

  async function updateBorrowStatus(requestId, status) {
    try {
      const res = await fetch(`/api/borrow/${requestId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ status }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.error || "Status update failed");
        return;
      }

      setMessage(`Request updated to ${status}`);
      fetchBorrowRequests();
    } catch {
      setMessage("Status update failed");
    }
  }

  if (!token) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="brand">Library Management System</div>
          <h1>Welcome back</h1>
          <p className="muted">
            Sign in with the test accounts provided in the examination paper.
          </p>

          <form className="auth-form" onSubmit={handleLogin}>
            <label>
              Email
              <input
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@test.com"
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="admin123"
              />
            </label>

            {loginError && <div className="alert danger">{loginError}</div>}

            <button className="primary-btn full" type="submit">
              Login
            </button>
          </form>

          <div className="demo-accounts">
            <div>
              <strong>Admin:</strong> admin@test.com / admin123
            </div>
            <div>
              <strong>User:</strong> user@test.com / user123
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="logo">📚</div>
          <div>
            <h2>Library</h2>
            <p>{user?.role}</p>
          </div>
        </div>

        <nav className="nav">
          <button
            className={activePage === "books" ? "nav-btn active" : "nav-btn"}
            onClick={() => setActivePage("books")}
          >
            Books
          </button>

          {isAdmin && (
            <button
              className={activePage === "manage" ? "nav-btn active" : "nav-btn"}
              onClick={() => setActivePage("manage")}
            >
              Manage Books
            </button>
          )}

          <button
            className={activePage === "borrow" ? "nav-btn active" : "nav-btn"}
            onClick={() => setActivePage("borrow")}
          >
            Borrow Requests
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="user-box">
            <div className="user-email">{user?.email}</div>
            <div className="user-role">{user?.role}</div>
          </div>
          <button className="ghost-btn full" onClick={logout}>
            Logout
          </button>
        </div>
      </aside>

      <main className="content">
        <header className="topbar">
          <div>
            <h1>Library Dashboard</h1>
            <p className="muted">
              Manage books, search records, and control borrow requests.
            </p>
          </div>
          <button className="primary-btn" onClick={() => {
            fetchBooks();
            fetchBorrowRequests();
          }}>
            Refresh Data
          </button>
        </header>

        {message && <div className="alert info">{message}</div>}

        {activePage === "books" && (
          <>
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Search Books</h2>
                  <p className="muted">Filter by title and author name</p>
                </div>
              </div>

              <div className="search-grid">
                <input
                  value={searchTitle}
                  onChange={(e) => setSearchTitle(e.target.value)}
                  placeholder="Search by title"
                />
                <input
                  value={searchAuthor}
                  onChange={(e) => setSearchAuthor(e.target.value)}
                  placeholder="Search by author"
                />
                <button className="primary-btn" onClick={fetchBooks}>
                  Search
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Book List</h2>
                  <p className="muted">
                    {isAdmin
                      ? "Admin can view all books including deleted books."
                      : "Users can view available books only."}
                  </p>
                </div>
              </div>

              {loadingBooks ? (
                <div className="empty-state">Loading books...</div>
              ) : books.length === 0 ? (
                <div className="empty-state">No books found.</div>
              ) : (
                <div className="book-grid">
                  {books.map((book) => (
                    <div className="book-card" key={book._id}>
                      <div className="book-card-top">
                        <h3>{book.title}</h3>
                        <span className={statusClass(book.status || "ACTIVE")}>
                          {book.status || "ACTIVE"}
                        </span>
                      </div>

                      <div className="book-meta">
                        <div><strong>Author:</strong> {book.author}</div>
                        <div><strong>Quantity:</strong> {book.quantity}</div>
                        <div><strong>Location:</strong> {book.location}</div>
                      </div>

                      <div className="card-actions">
                        {isAdmin && (
                          <>
                            <button
                              className="ghost-btn"
                              onClick={() => startEdit(book)}
                            >
                              Edit
                            </button>
                            <button
                              className="danger-btn"
                              onClick={() => softDeleteBook(book._id)}
                            >
                              Soft Delete
                            </button>
                          </>
                        )}

                        {isUser && book.status !== "DELETED" && (
                          <button
                            className="primary-btn"
                            onClick={() => borrowBook(book._id)}
                          >
                            Borrow
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activePage === "manage" && isAdmin && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>{editingBookId ? "Update Book" : "Create Book"}</h2>
                <p className="muted">
                  Only admin users can create, update, and delete book data.
                </p>
              </div>
            </div>

            <form className="book-form" onSubmit={submitBook}>
              <input
                name="title"
                value={bookForm.title}
                onChange={handleBookFormChange}
                placeholder="Book title"
                required
              />
              <input
                name="author"
                value={bookForm.author}
                onChange={handleBookFormChange}
                placeholder="Author"
                required
              />
              <input
                name="quantity"
                type="number"
                value={bookForm.quantity}
                onChange={handleBookFormChange}
                placeholder="Quantity"
                required
              />
              <input
                name="location"
                value={bookForm.location}
                onChange={handleBookFormChange}
                placeholder="Location"
                required
              />

              <div className="form-actions">
                <button className="primary-btn" type="submit">
                  {editingBookId ? "Update Book" : "Create Book"}
                </button>

                <button
                  className="ghost-btn"
                  type="button"
                  onClick={resetBookForm}
                >
                  Clear
                </button>
              </div>
            </form>
          </section>
        )}

        {activePage === "borrow" && (
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Borrow Requests</h2>
                <p className="muted">
                  {isAdmin
                    ? "Admin can review all requests and update request status."
                    : "Users can view their own borrow requests."}
                </p>
              </div>
            </div>

            {loadingRequests ? (
              <div className="empty-state">Loading requests...</div>
            ) : borrowRequests.length === 0 ? (
              <div className="empty-state">No borrow requests found.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>User ID</th>
                      <th>Book ID</th>
                      <th>Target Date</th>
                      <th>Created At</th>
                      <th>Status</th>
                      {isAdmin && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {borrowRequests.map((req) => (
                      <tr key={req._id}>
                        <td>{req.userId}</td>
                        <td>{req.bookId}</td>
                        <td>{req.targetDate}</td>
                        <td>{formatDate(req.createdAt)}</td>
                        <td>
                          <span className={statusClass(req.status)}>
                            {req.status}
                          </span>
                        </td>
                        {isAdmin && (
                          <td>
                            <div className="table-actions">
                              <button
                                className="primary-btn small"
                                onClick={() => updateBorrowStatus(req._id, "ACCEPTED")}
                              >
                                Accept
                              </button>
                              <button
                                className="warning-btn small"
                                onClick={() =>
                                  updateBorrowStatus(req._id, "CLOSE-NO-AVAILABLE-BOOK")
                                }
                              >
                                No Book
                              </button>
                              <button
                                className="danger-btn small"
                                onClick={() => updateBorrowStatus(req._id, "CANCEL-ADMIN")}
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}