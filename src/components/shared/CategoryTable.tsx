import type { CategoryDto } from "../../types/category";
import { radius } from "../../theme";
import { useTheme } from "../../context/ThemeContext";
import { EditDeleteActions } from "./EditDeleteActions";

interface CategoryTableProps {
  categories: CategoryDto[];
  isLoading?: boolean;
  onEdit?: (category: CategoryDto) => void;
  onDelete?: (id: string) => void;
}

export function CategoryTable({
  categories,
  isLoading,
  onEdit,
  onDelete,
}: CategoryTableProps) {
  const { colors } = useTheme();

  const cellStyle: React.CSSProperties = {
    padding: "8px 16px",
    fontSize: "14px",
    color: colors.textSecondary,
    borderBottom: `1px solid ${colors.border}`,
    overflowWrap: "anywhere",
  };

  const headStyle: React.CSSProperties = {
    ...cellStyle,
    fontWeight: 500,
    fontSize: "12px",
    textAlign: "left",
  };

  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          padding: "12px",
        }}
      >
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            style={{
              height: "44px",
              background: colors.bgCardElevated,
              borderRadius: radius.sm,
              opacity: 0.5,
            }}
          />
        ))}
      </div>
    );
  }

  const emptyState = (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', padding: '64px 24px', textAlign: 'center' }}>
      <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: colors.bgCardElevated, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.textSecondary }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
      </div>
      <div>
        <div style={{ fontSize: '15px', fontWeight: 600, color: colors.textPrimary, marginBottom: '6px' }}>Você ainda não tem categorias</div>
        <div style={{ fontSize: '13px', color: colors.textSecondary, maxWidth: '280px', margin: '0 auto', lineHeight: 1.5 }}>
          Não encontramos nenhum registro. Crie sua primeira categoria no botão <b>+ Nova categoria</b>.
        </div>
      </div>
    </div>
  )

  return (
    <div>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={headStyle}>Nome</th>
            {(onEdit || onDelete) && <th style={headStyle}></th>}
          </tr>
        </thead>
        <tbody>
          {categories.length === 0 && (
            <tr>
              <td colSpan={2} style={{ padding: 0 }}>
                {emptyState}
              </td>
            </tr>
          )}
          {categories.map((category) => (
            <tr key={category.id} style={{ cursor: "default" }}>
              <td
                style={{
                  ...cellStyle,
                  color: colors.textPrimary,
                  fontWeight: 500,
                }}
              >
                {category.name}
              </td>
              {(onEdit || onDelete) && (
                <td style={{ ...cellStyle, textAlign: "right" }}>
                  <EditDeleteActions
                    name={category.name}
                    onEdit={onEdit && (() => onEdit(category))}
                    onDelete={onDelete && (() => onDelete(category.id))}
                  />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
