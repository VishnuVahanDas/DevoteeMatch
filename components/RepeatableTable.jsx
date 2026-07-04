"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

function makeRow(columns) {
  return {
    id: (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function")
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ...columns.reduce((acc, column) => {
      acc[column.name] = "";
      return acc;
    }, {}),
  };
}

function normalizeRows(initialRows, columns) {
  if (!Array.isArray(initialRows) || initialRows.length === 0) {
    return [makeRow(columns)];
  }

  const rows = initialRows
    .map((row) => ({
      id: row && typeof row === "object" && row.id ? String(row.id) : makeRow(columns).id,
      ...columns.reduce((acc, column) => {
        const value = row && typeof row === "object" ? row[column.name] : "";
        acc[column.name] = value == null ? "" : String(value);
        return acc;
      }, {}),
    }))
    .filter((row) => columns.some((column) => String(row[column.name] || "").trim() !== ""));

  return rows.length > 0 ? rows : [makeRow(columns)];
}

function serializeRows(rows, columns) {
  return rows
    .map((row) => {
      const cleaned = {};
      let hasValue = false;

      columns.forEach((column) => {
        const value = row[column.name];
        if (String(value || "").trim() !== "") {
          hasValue = true;
        }
        cleaned[column.name] = value;
      });

      return hasValue ? cleaned : null;
    })
    .filter(Boolean);
}

export default function RepeatableTable({
  title,
  description,
  storageName,
  columns,
  initialRows,
  addLabel = "Add another row",
}) {
  const [rows, setRows] = useState(() => normalizeRows(initialRows, columns));

  const updateCell = (rowId, columnName, value) => {
    setRows((current) =>
      current.map((row) => (row.id === rowId ? { ...row, [columnName]: value } : row)),
    );
  };

  const addRow = () => {
    setRows((current) => [...current, makeRow(columns)]);
  };

  const removeRow = (rowId) => {
    setRows((current) => {
      if (current.length === 1) return current;
      const next = current.filter((row) => row.id !== rowId);
      return next.length > 0 ? next : [makeRow(columns)];
    });
  };

  const payload = serializeRows(rows, columns);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
          {description ? <p className="text-sm text-[#6B5B4F] mt-1">{description}</p> : null}
        </div>

        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-2 self-start rounded-full border border-[#E8DFD0] px-4 py-2 text-sm hover:bg-[#FDF8F0]"
        >
          <Plus size={16} /> {addLabel}
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E8DFD0] bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-[#FCF7EF] text-left">
            <tr>
              <th className="px-4 py-3 text-xs uppercase tracking-[1.6px] text-[#6B5B4F]">#</th>
              {columns.map((column) => (
                <th key={column.name} className="px-4 py-3 text-xs uppercase tracking-[1.6px] text-[#6B5B4F]">
                  {column.label}
                </th>
              ))}
              <th className="px-4 py-3 text-xs uppercase tracking-[1.6px] text-[#6B5B4F]">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id} className="border-t border-[#F0E6D8] align-top">
                <td className="px-4 py-3 text-[#6B5B4F]">{index + 1}</td>
                {columns.map((column) => (
                  <td key={column.name} className="px-4 py-3">
                    {column.type === "select" ? (
                      <select
                        value={row[column.name]}
                        onChange={(event) => updateCell(row.id, column.name, event.target.value)}
                        className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
                        aria-label={`${title} ${column.label} row ${index + 1}`}
                      >
                        <option value="">Select...</option>
                        {column.options.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={column.type || "text"}
                        value={row[column.name]}
                        onChange={(event) => updateCell(row.id, column.name, event.target.value)}
                        placeholder={column.placeholder || ""}
                        className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
                        aria-label={`${title} ${column.label} row ${index + 1}`}
                        min={column.min}
                        max={column.max}
                        step={column.step}
                      />
                    )}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    disabled={rows.length === 1}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E8DFD0] px-3 py-2 text-xs text-[#9B2335] hover:bg-[#FFF6F1] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Trash2 size={14} /> Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <input type="hidden" name={storageName} value={JSON.stringify(payload)} />
    </div>
  );
}
