import { useMemo, useState } from "react";
import { toast } from "react-toastify";
import { Button } from "../../components/shared/Button";
import { FormDialog } from "../../components/shared/FormDialog";
import { FormField } from "../../components/shared/FormField";
import { Page } from "../../components/shared/Page";
import { CategoryTable } from "../../components/shared/CategoryTable";
import {
  useCategories,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from "../../hooks/useCategories";
import { useConfirm } from "../../hooks/useConfirm";
import { useInputStyle } from "../../hooks/useInputStyle";
import { useSingleRun } from "../../hooks/useSingleRun";
import { categorySchema } from "../../schemas/category.schema";
import { radius } from "../../theme";
import { useTheme } from "../../context/ThemeContext";

// The API client rejects with a plain { message, requestId }, not an Error.
const errorMessage = (error: unknown, fallback: string) =>
  typeof error === "object" && error !== null && "message" in error && error.message ? String(error.message) : fallback;

export function CategoriesPage() {
  const { colors } = useTheme();
  const inputStyle = useInputStyle();
  const { confirm, confirmDialog } = useConfirm();
  const { data: categories = [], isLoading: catLoading, isError, isSuccess } = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCatgory = useDeleteCategory();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const totalCategories = categories.length;

  const latestCategory = useMemo(
    () => categories.at(-1)?.name ?? "Sem categorias ainda",
    [categories],
  );

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setFormError(null);
    setIsCreateModalOpen(true);
  };

  const handleEdit = (category: { id: string; name: string }) => {
    setEditingId(category.id);
    setName(category.name);
    setFormError(null);
    setIsCreateModalOpen(true);
  };

  const closeCreateModal = () => {
    if (createCategory.isPending || updateCategory.isPending) return;
    setIsCreateModalOpen(false);
    setEditingId(null);
    setName("");
    setFormError(null);
  };

  const handleSaveCategory = useSingleRun(async () => {
    const parsed = categorySchema.safeParse({ name: name.trim() });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Nome inválido");
      return;
    }

    try {
      if (editingId) {
        await updateCategory.mutateAsync({ id: editingId, data: parsed.data });
        toast.success("Categoria atualizada com sucesso!");
      } else {
        await createCategory.mutateAsync(parsed.data);
        toast.success("Categoria criada com sucesso!");
      }
      closeCreateModal();
    } catch (error) {
      setFormError(errorMessage(error, "Não foi possível salvar a categoria"));
    }
  });

  const handleDeleteCategory = async (categoryId: string) => {
    // The API deletes the category's transactions along with it, so say so before doing it.
    const categoryName = categories.find((c) => c.id === categoryId)?.name ?? "";
    const yes = await confirm({
      title: "Excluir categoria?",
      text: `"${categoryName}" e todas as transações dela serão excluídas. Não é possível desfazer.`,
      confirmLabel: "Excluir",
      danger: true,
    });
    if (!yes) return;
    try {
      await deleteCatgory.mutateAsync(categoryId);
    } catch (error) {
      toast.error(errorMessage(error, "Não foi possível remover a categoria"));
    }
  };

  return (
    <>
      <Page title="Categorias" actions={<Button variant="primary" onClick={openCreateModal}>+ Nova categoria</Button>}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
            gap: "14px",
            marginBottom: "16px",
          }}
        >
          <SummaryCard
            label="Categorias cadastradas"
            value={isSuccess ? String(totalCategories) : "—"}
            colors={colors}
          />
          <SummaryCard
            label="Última categoria"
            value={isSuccess ? latestCategory : "—"}
            colors={colors}
          />
        </div>

        {isError && !isSuccess ? (
          <div role="alert" style={{ color: colors.expense, fontSize: "14px", padding: "24px 0" }}>
            Não foi possível carregar as categorias. Verifique sua conexão e recarregue a página.
          </div>
        ) : (
          <div
            style={{
              background: colors.bgCard,
              border: `1px solid ${colors.cardBorder}`, boxShadow: colors.cardShadow,
              borderRadius: radius.lg,
              overflow: "hidden",
            }}
          >
            <CategoryTable
              categories={categories}
              isLoading={catLoading}
              onEdit={handleEdit}
              onDelete={(id) => handleDeleteCategory(id)}
            />
          </div>
        )}
      </Page>

      {confirmDialog}
      {isCreateModalOpen && (
        <FormDialog
          title={editingId ? "Editar categoria" : "Nova categoria"}
          maxWidth={420}
          error={formError}
          isSaving={createCategory.isPending || updateCategory.isPending}
          onClose={closeCreateModal}
          onSave={() => void handleSaveCategory()}
        >
          <FormField label="Nome">
            <input
              autoFocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (formError) setFormError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void handleSaveCategory();
                }
              }}
              placeholder="Ex.: Alimentação"
              style={inputStyle}
            />
          </FormField>
        </FormDialog>
      )}
    </>
  );
}

function SummaryCard({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <div
      style={{
        background: colors.bgCard,
        border: `1px solid ${colors.cardBorder}`, boxShadow: colors.cardShadow,
        borderRadius: radius.lg,
        padding: "20px",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontSize: "16px",
          fontWeight: 600,
          color: colors.textSecondary,
          marginBottom: "12px",
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: "30px",
          fontWeight: 700,
          color: colors.textPrimary,
          letterSpacing: "-0.03em",
          lineHeight: 1.1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </div>
    </div>
  );
}
