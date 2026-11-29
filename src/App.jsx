import { useState, useEffect, useMemo, useRef } from "react";
import "./index.css";

/* ============ HELPERS ============ */
const LS_KEY = "gym_manager_members_v1";
const today = () => new Date().toISOString().split("T")[0];

const addMonths = (dateStr, months) => {
  const d = new Date(dateStr);
  if (isNaN(d)) return dateStr;
  d.setMonth(d.getMonth() + Number(months));
  return d.toISOString().split("T")[0];
};

const daysBetween = (from, to) => {
  const f = new Date(from);
  const t = new Date(to);
  return Math.round((t - f) / (1000 * 60 * 60 * 24));
};

const daysToExpiry = (expiry) => daysBetween(today(), expiry);

const fmtDate = (d) => {
  if (!d) return "—";
  const dt = new Date(d);
  if (isNaN(dt)) return d;
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

const fmtMoney = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

const initials = (name) =>
  name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const statusOf = (m) => {
  const total = Number(m.totalPrice) || 0;
  const paid = (m.payments || []).reduce((s, p) => s + Number(p.amount), 0);
  const remaining = total - paid;
  const dte = daysToExpiry(m.expiryDate);
  return { total, paid, remaining, dte };
};

/* ============ SAMPLE DATA ============ */
const buildSamples = () => {
  const t = new Date();
  const offset = (days) => {
    const d = new Date(t);
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  };
  const pay = (amount, daysAgo, method = "Cash", note = "") => ({
    id: uid(),
    amount: String(amount),
    date: offset(-daysAgo),
    method,
    note,
  });

  const mk = (name, phone, age, gender, plan, months, total, start, paidArr) => ({
    id: uid(),
    name, phone, age: String(age), gender,
    plan, durationMonths: String(months),
    totalPrice: String(total),
    startDate: start,
    expiryDate: addMonths(start, months),
    joiningDate: start,
    payments: paidArr,
    createdAt: new Date(start).getTime(),
  });

  return [
    mk("Rahul Sharma", "9876543210", 28, "Male", "1 Month", 1, 1500, offset(-28), [pay(1500, 28, "UPI")]), // expiring in 2 days
    mk("Priya Patel", "9823456781", 24, "Female", "3 Months", 3, 4000, offset(-85), [pay(4000, 85, "Cash")]), // expiring in 5 days
    mk("Amit Kumar", "9812345678", 32, "Male", "12 Months", 12, 12000, offset(-15), [pay(12000, 15, "UPI")]), // fully paid, active
    mk("Sneha Reddy", "9765432180", 26, "Female", "6 Months", 6, 7000, offset(-30), [pay(4000, 30, "Cash"), pay(1000, 10, "UPI")]), // partially paid
    mk("Vikram Singh", "9911223344", 35, "Male", "1 Month", 1, 2000, offset(-45), [pay(500, 45, "Cash")]), // expired + pending
    mk("Anjali Mehta", "9877001122", 29, "Female", "3 Months", 3, 5000, offset(-10), [pay(5000, 10, "UPI")]), // fully paid active
    mk("Rohit Verma", "9833445566", 22, "Male", "1 Month", 1, 1500, offset(-20), [pay(1000, 20, "Cash")]), // pending, expiring in ~10 days
    mk("Neha Joshi", "9822114455", 27, "Female", "6 Months", 6, 8000, offset(-60), [pay(8000, 60, "UPI")]), // active
    mk("Karan Malhotra", "9878665544", 31, "Male", "12 Months", 12, 15000, offset(-5), [pay(15000, 5, "UPI")]), // active fully paid
    mk("Pooja Nair", "9811009988", 25, "Female", "3 Months", 3, 4500, offset(-100), [pay(2000, 100, "Cash"), pay(1000, 40, "Cash")]), // expired, pending
    mk("Suresh Iyer", "9800776655", 40, "Male", "6 Months", 6, 9000, offset(-3), []), // brand new, fully pending
    mk("Divya Kapoor", "9855443322", 30, "Female", "1 Month", 1, 1800, offset(-29), [pay(1800, 29, "UPI")]), // expiring in ~1-2 days
  ];
};

/* ============ STORAGE ============ */
const loadMembers = () => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (e) {}
  const samples = buildSamples();
  localStorage.setItem(LS_KEY, JSON.stringify(samples));
  return samples;
};

const saveMembers = (arr) => localStorage.setItem(LS_KEY, JSON.stringify(arr));

/* ============ SMALL COMPONENTS ============ */
function Badge({ children, tone = "gray" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

function MembershipBadge({ member }) {
  const { remaining, dte } = statusOf(member);
  if (dte < 0) return <Badge tone="red">Expired {Math.abs(dte)}d ago</Badge>;
  if (dte === 0) return <Badge tone="red">Expires today</Badge>;
  if (dte <= 2) return <Badge tone="red">Expires in {dte}d</Badge>;
  if (dte <= 7) return <Badge tone="amber">Expires in {dte}d</Badge>;
  if (remaining > 0) return <Badge tone="amber">Active · Pending</Badge>;
  return <Badge tone="green">Active</Badge>;
}

function PaymentBadge({ member }) {
  const { remaining } = statusOf(member);
  if (remaining <= 0) return <Badge tone="green">Paid</Badge>;
  return <Badge tone="amber">Pending {fmtMoney(remaining)}</Badge>;
}

function WhatsAppButton({ member, onMessage }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const send = (kind) => {
    const { remaining, dte } = statusOf(member);
    let msg = "";
    const greet = `Hi ${member.name.split(" ")[0]},`;
    if (kind === "expiry") {
      msg = `🏋️ *Gym Manager Reminder*\n\n${greet}\n\nYour gym membership expires on *${fmtDate(member.expiryDate)}*${dte >= 0 ? ` (in ${dte} day${dte === 1 ? "" : "s"})` : " (already expired)"}.\n\nPlease renew to continue your fitness journey. 💪`;
    } else if (kind === "payment") {
      msg = `🏋️ *Gym Manager Reminder*\n\n${greet}\n\nYour pending membership fee is *${fmtMoney(remaining)}*.\n\nKindly clear the dues at your earliest convenience. Thank you! 🙏`;
    } else {
      msg = `🏋️ *Gym Manager*\n\n${greet}\n\nYour membership is due for renewal on *${fmtDate(member.expiryDate)}*. We'd love to have you continue training with us! 💪\n\nReply to confirm your renewal plan.`;
    }
    onMessage(member.phone, msg);
    setOpen(false);
  };

  return (
    <div className="wa-menu" ref={ref}>
      <button className="btn btn-wa btn-sm" onClick={() => setOpen(!open)} title="WhatsApp">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
        </svg>
        WhatsApp
      </button>
      {open && (
        <div className="wa-dropdown">
          <button className="wa-option" onClick={() => send("expiry")}>📅 Expiry Reminder</button>
          <button className="wa-option" onClick={() => send("payment")}>💰 Pending Payment Reminder</button>
          <button className="wa-option" onClick={() => send("renewal")}>🔄 Renewal Reminder</button>
        </div>
      )}
    </div>
  );
}

/* ============ DASHBOARD ============ */
function Dashboard({ members, goAdd, openMember }) {
  const stats = useMemo(() => {
    let active = 0, received = 0, pending = 0, expiring = 0, expired = 0;
    members.forEach((m) => {
      const { paid, remaining, dte } = statusOf(m);
      received += paid;
      if (remaining > 0) pending += remaining;
      if (dte < 0) expired++;
      else {
        active++;
        if (dte <= 7) expiring++;
      }
    });
    return { total: members.length, active, received, pending, expiring, expired };
  }, [members]);

  const recent = [...members].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 5);
  const upcoming = [...members]
    .filter((m) => { const d = daysToExpiry(m.expiryDate); return d >= 0 && d <= 7; })
    .sort((a, b) => daysToExpiry(a.expiryDate) - daysToExpiry(b.expiryDate))
    .slice(0, 5);
  const recentPayments = useMemo(() => {
    const all = [];
    members.forEach((m) =>
      (m.payments || []).forEach((p) => all.push({ ...p, memberName: m.name, memberId: m.id }))
    );
    return all.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
  }, [members]);

  const statsArr = [
    { label: "Total Members", value: stats.total, tone: "", icon: "👥", bg: "rgba(59,130,246,0.15)", color: "#60a5fa" },
    { label: "Active Members", value: stats.active, tone: "green", icon: "✅", bg: "rgba(34,197,94,0.15)", color: "#4ade80" },
    { label: "Money Received", value: fmtMoney(stats.received), tone: "green", icon: "💰", bg: "rgba(34,197,94,0.15)", color: "#4ade80" },
    { label: "Pending Fees", value: fmtMoney(stats.pending), tone: "red", icon: "⚠️", bg: "rgba(239,68,68,0.15)", color: "#f87171" },
    { label: "Expiring Soon", value: stats.expiring, tone: "amber", icon: "⏳", bg: "rgba(245,158,11,0.15)", color: "#fbbf24" },
    { label: "Expired", value: stats.expired, tone: "red", icon: "🚫", bg: "rgba(239,68,68,0.15)", color: "#f87171" },
  ];

  return (
    <div>
      <div className="section-head" style={{ marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Dashboard</h1>
          <p style={{ color: "var(--gray-500)", fontSize: 13, marginTop: 2 }}>Overview of your gym at a glance</p>
        </div>
        <button className="btn btn-primary" onClick={goAdd}>＋ Add Member</button>
      </div>

      <div className="stat-grid">
        {statsArr.map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-icon" style={{ background: s.bg, color: s.color }}>{s.icon}</div>
            <div className="stat-label">{s.label}</div>
            <div className={`stat-value ${s.tone}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="dash-lists">
        <div className="card">
          <div className="section-head"><h3 className="section-title">Recently Added</h3></div>
          {recent.length === 0 ? (
            <div className="empty">No members yet</div>
          ) : (
            recent.map((m) => (
              <div key={m.id} className="list-item" onClick={() => openMember(m.id)} style={{ cursor: "pointer" }}>
                <div className="li-left">
                  <div className="avatar">{initials(m.name)}</div>
                  <div className="li-info">
                    <div className="li-title">{m.name}</div>
                    <div className="li-sub">{m.phone} · {m.plan}</div>
                  </div>
                </div>
                <MembershipBadge member={m} />
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div className="section-head"><h3 className="section-title">Upcoming Expiries</h3></div>
          {upcoming.length === 0 ? (
            <div className="empty">No memberships expiring in 7 days</div>
          ) : (
            upcoming.map((m) => {
              const d = daysToExpiry(m.expiryDate);
              return (
                <div key={m.id} className="list-item" onClick={() => openMember(m.id)} style={{ cursor: "pointer" }}>
                  <div className="li-left">
                    <div className="avatar">{initials(m.name)}</div>
                    <div className="li-info">
                      <div className="li-title">{m.name}</div>
                      <div className="li-sub">{fmtDate(m.expiryDate)}</div>
                    </div>
                  </div>
                  <Badge tone={d <= 2 ? "red" : "amber"}>{d === 0 ? "Today" : `in ${d}d`}</Badge>
                </div>
              );
            })
          )}
        </div>

        <div className="card">
          <div className="section-head"><h3 className="section-title">Recent Payments</h3></div>
          {recentPayments.length === 0 ? (
            <div className="empty">No payments yet</div>
          ) : (
            recentPayments.map((p) => (
              <div key={p.id} className="list-item">
                <div className="li-left">
                  <div className="avatar" style={{ background: "rgba(34,197,94,0.15)" }}>₹</div>
                  <div className="li-info">
                    <div className="li-title">{p.memberName}</div>
                    <div className="li-sub">{fmtDate(p.date)} · {p.method}</div>
                  </div>
                </div>
                <div className="money-pos">{fmtMoney(p.amount)}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

/* ============ MEMBER FORM (ADD/EDIT) ============ */
function MemberForm({ initial, onSave, onCancel, title }) {
  const blank = {
    name: "", phone: "", age: "", gender: "Male", joiningDate: today(),
    plan: "1 Month", durationMonths: "1", totalPrice: "", startDate: today(),
    expiryDate: addMonths(today(), 1),
  };
  const [form, setForm] = useState(() => {
    if (initial) {
      const paid = (initial.payments || []).reduce((s, p) => s + Number(p.amount), 0);
      return {
        name: initial.name || "",
        phone: initial.phone || "",
        age: initial.age || "",
        gender: initial.gender || "Male",
        joiningDate: initial.joiningDate || initial.startDate,
        plan: initial.plan || "1 Month",
        durationMonths: initial.durationMonths || "1",
        totalPrice: initial.totalPrice || "",
        paid: String(paid),
        startDate: initial.startDate,
        expiryDate: initial.expiryDate,
      };
    }
    return { ...blank, paid: "" };
  });
  const [error, setError] = useState("");

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handlePlanChange = (val) => {
    const map = { "1 Month": 1, "3 Months": 3, "6 Months": 6, "12 Months": 12 };
    if (val === "Custom Plan") {
      set("plan", "Custom Plan");
    } else {
      const months = map[val];
      setForm((f) => ({
        ...f,
        plan: val,
        durationMonths: String(months),
        expiryDate: addMonths(f.startDate, months),
      }));
    }
  };

  const handleDurationChange = (val) => {
    setForm((f) => ({
      ...f,
      durationMonths: val,
      expiryDate: val && f.startDate ? addMonths(f.startDate, val) : f.expiryDate,
    }));
  };

  const handleStartChange = (val) => {
    setForm((f) => ({
      ...f,
      startDate: val,
      expiryDate: f.durationMonths ? addMonths(val, f.durationMonths) : f.expiryDate,
    }));
  };

  const total = Number(form.totalPrice) || 0;
  const paid = Number(form.paid) || 0;
  const remaining = total - paid;

  const submit = () => {
    if (!form.name.trim()) return setError("Please enter the member's name.");
    if (!form.phone.trim() || form.phone.replace(/\D/g, "").length < 10)
      return setError("Please enter a valid 10-digit mobile number.");
    if (!form.totalPrice || Number(form.totalPrice) < 0) return setError("Please enter a valid plan price.");
    if (!form.startDate) return setError("Please select a start date.");
    if (!form.durationMonths || Number(form.durationMonths) < 1)
      return setError("Please enter a valid duration.");
    setError("");
    onSave({
      name: form.name.trim(),
      phone: form.phone.trim(),
      age: form.age,
      gender: form.gender,
      joiningDate: form.joiningDate,
      plan: form.plan,
      durationMonths: form.durationMonths,
      totalPrice: form.totalPrice,
      startDate: form.startDate,
      expiryDate: form.expiryDate,
      _paidForEdit: form.paid,
    });
  };

  return (
    <div>
      <div className="modal-head">
        <div className="modal-title">{title}</div>
        <button className="modal-close" onClick={onCancel}>✕</button>
      </div>

      {error && <div className="alert alert-danger">⚠️ {error}</div>}

      <div className="form-grid">
        <div className="field full">
          <label>Full Name <span className="req">*</span></label>
          <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Rahul Sharma" />
        </div>
        <div className="field">
          <label>Mobile Number <span className="req">*</span></label>
          <input value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="10-digit number" />
        </div>
        <div className="field">
          <label>Age</label>
          <input type="number" value={form.age} onChange={(e) => set("age", e.target.value)} placeholder="e.g. 28" />
        </div>
        <div className="field">
          <label>Gender</label>
          <select value={form.gender} onChange={(e) => set("gender", e.target.value)}>
            <option>Male</option><option>Female</option><option>Other</option>
          </select>
        </div>
        <div className="field">
          <label>Joining Date</label>
          <input type="date" value={form.joiningDate} onChange={(e) => set("joiningDate", e.target.value)} />
        </div>
        <div className="field">
          <label>Membership Plan</label>
          <select value={form.plan} onChange={(e) => handlePlanChange(e.target.value)}>
            <option>1 Month</option>
            <option>3 Months</option>
            <option>6 Months</option>
            <option>12 Months</option>
            <option>Custom Plan</option>
          </select>
        </div>
        <div className="field">
          <label>Duration (months) <span className="req">*</span></label>
          <input
            type="number"
            min="1"
            value={form.durationMonths}
            onChange={(e) => handleDurationChange(e.target.value)}
            disabled={form.plan !== "Custom Plan" && form.plan !== ""}
            style={form.plan !== "Custom Plan" ? { opacity: 0.6 } : {}}
          />
          {form.plan !== "Custom Plan" && <span className="hint">Auto-set from plan</span>}
        </div>
        <
<div className="field">
          <label>Duration (months) <span className="req">*</span></label>
          <input
            type="number"
            min="1"
            value={form.durationMonths}
            onChange={(e) => handleDurationChange(e.target.value)}
            disabled={form.plan !== "Custom Plan" && form.plan !== ""}
            style={form.plan !== "Custom Plan" ? { opacity: 0.6 } : {}}
          />
          {form.plan !== "Custom Plan" && <span className="hint">Auto-set from plan</span>}
        </div>
        <div className="field">
          <label>Total Plan Price (₹) <span className="req">*</span></label>
          <input type="number" min="0" value={form.totalPrice} onChange={(e) => set("totalPrice", e.target.value)} placeholder="Enter any amount" />
          <span className="hint">You can set any price for each member</span>
        </div>
        <div className="field">
          <label>Amount Paid (₹)</label>
          <input type="number" min="0" value={form.paid} onChange={(e) => set("paid", e.target.value)} placeholder="0" />
        </div>
        <div className="field full">
          <label>Remaining Amount (auto)</label>
          <input readOnly value={fmtMoney(remaining)} />
          {remaining < 0 && (
            <span className="hint" style={{ color: "#f87171" }}>
              ⚠️ Paid amount exceeds plan price
            </span>
          )}
        </div>
        <div className="field">
          <label>Membership Start Date</label>
          <input type="date" value={form.startDate} onChange={(e) => handleStartChange(e.target.value)} />
        </div>
        <div className="field">
          <label>Membership Expiry Date</label>
          <input type="date" value={form.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} />
          <span className="hint">Auto-calculated from start + duration</span>
        </div>
      </div>

      <div className="modal-foot">
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" onClick={submit}>Save Member</button>
      </div>
    </div>
  );
}

/* ============ ADD PAYMENT ============ */
function PaymentForm({ member, onSave, onCancel }) {
  const { remaining } = statusOf(member);
  const [amount, setAmount] = useState(String(remaining > 0 ? remaining : ""));
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState("Cash");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return setError("Please enter a valid amount greater than 0.");
    setError("");
    onSave({ amount: String(amt), date, method, note });
  };

  return (
    <div>
      <div className="modal-head">
        <div className="modal-title">Add Payment</div>
        <button className="modal-close" onClick={onCancel}>✕</button>
      </div>

      <div className="alert alert-info">
        💡 Current pending balance: <strong style={{ marginLeft: 4 }}>{fmtMoney(remaining)}</strong>
      </div>

      {error && <div className="alert alert-danger">⚠️ {error}</div>}

      <div className="form-grid">
        <div className="field">
          <label>Payment Amount (₹) <span className="req">*</span></label>
          <input type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </div>
        <div className="field">
          <label>Payment Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="field full">
          <label>Payment Method</label>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option>Cash</option><option>UPI</option><option>Card</option><option>Other</option>
          </select>
        </div>
        <div className="field full">
          <label>Note (optional)</label>
          <textarea rows="2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Partial payment, balance next week" />
        </div>
      </div>

      <div className="modal-foot">
        <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" onClick={submit}>Save Payment</button>
      </div>
    </div>
  );
}

/* ============ MEMBERS LIST ============ */
function MembersList({ members, openMember, onWhatsApp }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");

  const filtered = useMemo(() => {
    return members.filter((m) => {
      const text = (m.name + " " + m.phone).toLowerCase();
      if (q && !text.includes(q.toLowerCase())) return false;
      const { remaining, dte } = statusOf(m);
      if (filter === "active") return dte >= 0;
      if (filter === "pending") return remaining > 0;
      if (filter === "expiring") return dte >= 0 && dte <= 7;
      if (filter === "expired") return dte < 0;
      return true;
    });
  }, [members, q, filter]);

  const chips = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "pending", label: "Pending Payment" },
    { key: "expiring", label: "Expiring Soon" },
    { key: "expired", label: "Expired" },
  ];

  return (
    <div>
      <div className="section-head" style={{ marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Members</h1>
          <p style={{ color: "var(--gray-500)", fontSize: 13, marginTop: 2 }}>{members.length} total members</p>
        </div>
      </div>

      <input
        className="search-box"
        style={{ marginBottom: 12 }}
        placeholder="🔍  Search by name or phone..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="filter-bar">
        {chips.map((c) => (
          <button
            key={c.key}
            className={`filter-chip ${filter === c.key ? "active" : ""}`}
            onClick={() => setFilter(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty">No members found</div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Plan</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Remaining</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((m) => {
                  const { total, paid, remaining } = statusOf(m);
                  return (
                    <tr key={m.id} onClick={() => openMember(m.id)}>
                      <td>
                        <div className="td-name">{m.name}</div>
                        <div className="td-sub">{m.phone}</div>
                      </td>
                      <td>{m.plan}</td>
                      <td>{fmtMoney(total)}</td>
                      <td className="money-pos">{fmtMoney(paid)}</td>
                      <td className={remaining > 0 ? "money-neg" : ""}>{remaining > 0 ? fmtMoney(remaining) : "—"}</td>
                      <td>{fmtDate(m.expiryDate)}</td>
                      <td><MembershipBadge member={m} /></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <WhatsAppButton member={m} onMessage={onWhatsApp} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="member-cards">
            {filtered.map((m) => {
              const { total, paid, remaining } = statusOf(m);
              return (
                <div key={m.id} className="member-card">
                  <div className="mc-top" onClick={() => openMember(m.id)}>
                    <div>
                      <div className="mc-name">{m.name}</div>
                      <div className="mc-phone">{m.phone} · {m.plan}</div>
                    </div>
                    <MembershipBadge member={m} />
                  </div>
                  <div onClick={() => openMember(m.id)}>
                    <div className="mc-row"><span>Total</span><span>{fmtMoney(total)}</span></div>
                    <div className="mc-row"><span>Paid</span><span className="money-pos">{fmtMoney(paid)}</span></div>
                    <div className="mc-row"><span>Remaining</span><span className={remaining > 0 ? "money-neg" : ""}>{remaining > 0 ? fmtMoney(remaining) : "—"}</span></div>
                    <div className="mc-row"><span>Expiry</span><span>{fmtDate(m.expiryDate)}</span></div>
                  </div>
                  <div className="mc-actions">
                    <button className="btn btn-ghost btn-sm" style={{ flex: 1 }} onClick={() => openMember(m.id)}>View</button>
                    <WhatsAppButton member={m} onMessage={onWhatsApp} />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/* ============ MEMBER PROFILE ============ */
function MemberProfile({ member, onBack, onEdit, onAddPayment, onDeletePayment, onWhatsApp }) {
  const { total, paid, remaining, dte } = statusOf(member);
  const payments = [...(member.payments || [])].sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div>
      <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ marginBottom: 16 }}>← Back to Members</button>

      <div className="profile-header">
        <div className="profile-avatar">{initials(member.name)}</div>
        <div className="profile-info">
          <div className="profile-name">{member.name}</div>
          <div className="profile-meta">
            {member.phone} · {member.gender}{member.age ? `, ${member.age} yrs` : ""}
          </div>
          <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap" }}>
            <MembershipBadge member={member} />
            <PaymentBadge member={member} />
          </div>
        </div>
        <div className="profile-actions">
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>✏️ Edit</button>
          <button className="btn btn-primary btn-sm" onClick={onAddPayment}>＋ Add Payment</button>
          <WhatsAppButton member={member} onMessage={onWhatsApp} />
        </div>
      </div>

      {dte < 0 && (
        <div className="alert alert-danger">🚫 This membership expired {Math.abs(dte)} day{Math.abs(dte) === 1 ? "" : "s"} ago. Consider a renewal reminder.</div>
      )}
      {dte >= 0 && dte <= 7 && (
        <div className="alert alert-warn">⏳ Membership expires in {dte} day{dte === 1 ? "" : "s"} ({fmtDate(member.expiryDate)}).</div>
      )}
      {remaining > 0 && (
        <div className="alert alert-warn">💰 Pending balance of {fmtMoney(remaining)}. Send a payment reminder if needed.</div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 className="section-title" style={{ marginBottom: 14 }}>Membership Details</h3>
        <div className="detail-grid">
          <div className="detail-box"><div className="detail-label">Plan</div><div className="detail-value">{member.plan}</div></div>
          <div className="detail-box"><div className="detail-label">Duration</div><div className="detail-value">{member.durationMonths} month{member.durationMonths == 1 ? "" : "s"}</div></div>
          <div className="detail-box"><div className="detail-label">Start Date</div><div className="detail-value">{fmtDate(member.startDate)}</div></div>
          <div className="detail-box"><div className="detail-label">Expiry Date</div><div className="detail-value">{fmtDate(member.expiryDate)}</div></div>
          <div className="detail-box"><div className="detail-label">Joining Date</div><div className="detail-value">{fmtDate(member.joiningDate)}</div></div>
          <div className="detail-box"><div className="detail-label">Total Plan Price</div><div className="detail-value">{fmtMoney(total)}</div></div>
          <div className="detail-box"><div className="detail-label">Total Paid</div><div className="detail-value" style={{ color: "var(--green-400)" }}>{fmtMoney(paid)}</div></div>
          <div className="detail-box">
            <div className="detail-label">Remaining</div>
            <div className="detail-value" style={{ color: remaining > 0 ? "#f87171" : "var(--green-400)" }}>
              {remaining > 0 ? fmtMoney(remaining) : "Fully Paid ✓"}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <h3 className="section-title">Payment History ({payments.length})</h3>
        </div>
        {payments.length === 0 ? (
          <div className="empty">No payments recorded yet</div>
        ) : (
          payments.map((p) => (
            <div key={p.id} className="pay-item">
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{fmtMoney(p.amount)} <span style={{ color: "var(--gray-500)", fontWeight: 400 }}>· {p.method}</span></div>
                <div className="li-sub">{fmtDate(p.date)}{p.note ? ` · ${p.note}` : ""}</div>
              </div>
              <button className="btn btn-danger btn-sm" onClick={() => onDeletePayment(member.id, p.id)}>Delete</button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/* ============ APP ============ */
export default function App() {
  const [members, setMembers] = useState(() => loadMembers());
  const [page, setPage] = useState("dashboard"); // dashboard | members | add | profile
  const [activeId, setActiveId] = useState(null);
  const [modal, setModal] = useState(null); // { type: 'add' | 'edit' | 'payment' }

  useEffect(() => { saveMembers(members); }, [members]);

  const openMember = (id) => { setActiveId(id); setPage("profile"); };
  const activeMember = members.find((m) => m.id === activeId);

  // ADD MEMBER
  const handleAddMember = (data) => {
    const paid = Number(data._paidForEdit) || 0;
    const { _paidForEdit, ...clean } = data;
    const newMember = {
      ...clean,
      id: uid(),
      createdAt: Date.now(),
      payments: paid > 0 ? [{ id: uid(), amount: String(paid), date: today(), method: "Cash", note: "Initial payment" }] : [],
    };
    setMembers((prev) => [newMember, ...prev]);
    setModal(null);
    setPage("dashboard");
  };

  // EDIT MEMBER
  const handleEditMember = (data) => {
    const { _paidForEdit, ...clean } = data;
    setMembers((prev) =>
      prev.map((m) => (m.id === activeId ? { ...m, ...clean } : m))
    );
    setModal(null);
  };

  // ADD PAYMENT
  const handleAddPayment = (pay) => {
    setMembers((prev) =>
      prev.map((m) =>
        m.id === activeId
          ? { ...m, payments: [...(m.payments || []), { id: uid(), ...pay }] }
          : m
      )
    );
    setModal(null);
  };

  // DELETE PAYMENT
  const handleDeletePayment = (memberId, payId) => {
    if (!window.confirm("Delete this payment record? This cannot be undone.")) return;
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, payments: (m.payments || []).filter((p) => p.id !== payId) }
          : m
      )
    );
  };

  // WHATSAPP
  const openWhatsApp = (phone, message) => {
    const num = phone.replace(/\D/g, "");
    const full = num.length === 10 ? "91" + num : num;
    const url = `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank");
  };

  // RESET
  const handleReset = () => {
    if (!window.confirm("⚠️ This will delete all data and restore the 12 sample members. Continue?")) return;
    const samples = buildSamples();
    setMembers(samples);
    saveMembers(samples);
    setPage("dashboard");
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">GM</div>
          <div>
            <div className="brand-name">GYM MANAGER</div>
            <div className="brand-sub">Owner Dashboard</div>
          </div>
        </div>
        <nav className="nav">
          <button className={`nav-btn ${page === "dashboard" ? "active" : ""}`} onClick={() => setPage("dashboard")}>📊 Dashboard</button>
          <button className={`nav-btn ${page === "members" || page === "profile" ? "active" : ""}`} onClick={() => setPage("members")}>👥 Members</button>
          <button className={`nav-btn ${page === "add" ? "active" : ""}`} onClick={() => { setActiveId(null); setPage("add"); }}>＋ Add Member</button>
          <button className="nav-btn" onClick={handleReset}>🔄 Reset</button>
        </nav>
      </header>

      <main className="main">
        {page === "dashboard" && (
          <Dashboard
            members={members}
            goAdd={() => setPage("add")}
            openMember={openMember}
          />
        )}
        {page === "members" && (
          <MembersList members={members} openMember={openMember} onWhatsApp={openWhatsApp} />
        )}
        {page === "add" && (
          <div>
            <button className="btn btn-ghost btn-sm" onClick={() => setPage("dashboard")} style={{ marginBottom: 16 }}>← Back</button>
            <div className="card" style={{ maxWidth: 720 }}>
              <div style={{ marginBottom: 18 }}>
                <h2 style={{ fontSize: 20, fontWeight: 800 }}>Add New Member</h2>
                <p style={{ color: "var(--gray-500)", fontSize: 13, marginTop: 2 }}>Fill in details. Remaining amount is auto-calculated.</p>
              </div>
              <MemberForm
                title="New Member"
                onSave={handleAddMember}
                onCancel={() => setPage("dashboard")}
              />
            </div>
          </div>
        )}
        {page === "profile" && activeMember && (
          <MemberProfile
            member={activeMember}
            onBack={() => setPage("members")}
            onEdit={() => setModal({ type: "edit" })}
            onAddPayment={() => setModal({ type: "payment" })}
            onDeletePayment={handleDeletePayment}
            onWhatsApp={openWhatsApp}
          />
        )}
      </main>

      {modal?.type === "edit" && activeMember && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setModal(null)}>
          <div className="modal">
            <MemberForm
              initial={activeMember}
              title="Edit Member"
              onSave={handleEditMember}
              onCancel={() => setModal(null)}
            />
          </div>
        </div>
      )}

      {modal?.type === "payment" && activeMember && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setModal(null)}>
          <div className="modal">
            <PaymentForm
              member={activeMember}
              onSave={handleAddPayment}
              onCancel={() => setModal(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
