// Shelf 2.6.1 · Adaptación local de Arco Iris, 22/12/2026. Ver LICENSE.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Popover, PopoverTrigger, PopoverPortal, PopoverContent } from "@radix-ui/react-popover";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "../shared/tooltip";
import { Button } from "../shared/button";
import { ButtonGroup } from "../shared/button-group";
import { Card } from "../shared/card";
import FormRow from "../forms/form-row";
import Input from "../forms/input";
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from "../forms/select";
import When from "../when/when";
import { tw } from "~/utils/tw";
import { categories, saveAsset, readPhoto, type Asset } from "~/inventory";

const AssetType = { INDIVIDUAL: "INDIVIDUAL", QUANTITY_TRACKED: "QUANTITY_TRACKED" } as const;
type AssetType = Asset["type"];
const ConsumptionType = { ONE_WAY: "ONE_WAY", TWO_WAY: "TWO_WAY" } as const;
type ConsumptionType = NonNullable<Asset["consumptionType"]>;
const ASSET_TYPE_LABELS = { INDIVIDUAL: "Individual", QUANTITY_TRACKED: "Por cantidad" };
const ASSET_QUANTITY_FIGURE_LABELS = { TOTAL: "Cantidad" };
const CONSUMPTION_TYPE_LABELS = { ONE_WAY: "Consumible", TWO_WAY: "Retornable" };
const CONSUMPTION_TYPE_DESCRIPTIONS = { ONE_WAY: "se entrega para su uso", TWO_WAY: "se devuelve al almacén" };

export function AssetForm({ asset, setHeading, initialCategory }: {
  asset?: Asset;
  initialCategory: string;
  setHeading: (name: string) => void;
}) {
  const navigate = useNavigate();
  const [disabled, setDisabled] = useState(false);
  const [error, setError] = useState("");
  const [category, setCategory] = useState(asset?.categoryId ?? initialCategory);
  const [photo, setPhoto] = useState(asset?.mainImage);
  const [selectedAssetType, setSelectedAssetType] = useState<AssetType>(asset?.type ?? "QUANTITY_TRACKED");
  const [consumptionTypeError, setConsumptionTypeError] = useState<string>();
  const { title, minQuantity, unitOfMeasure, quantity, consumptionType } = asset ?? {};
  const isQtyTracked = selectedAssetType === AssetType.QUANTITY_TRACKED;
  const isEditMode = Boolean(asset);
  const trackingMethodHint = "El seguimiento se elige al crear el artículo.";
  const cancelTo = "/assets";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    if (isQtyTracked && !data.get("consumptionType")) {
      setConsumptionTypeError("Elige el tipo de uso.");
      event.currentTarget.querySelector<HTMLElement>('[aria-haspopup="dialog"]')?.focus();
      return;
    }
    if (!String(data.get("title")).trim()) {
      setError("Escribe un nombre para el artículo.");
      event.currentTarget.querySelector<HTMLInputElement>('[name="title"]')?.focus();
      return;
    }
    const another = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") === "addAnother";
    setDisabled(true);
    try {
      await saveAsset(data, category, photo, asset);
      navigate(another ? "/assets/new?category=" + category : cancelTo, { replace: true });
    } catch {
      setError("No se pudo guardar en este equipo. Comprueba el espacio disponible y vuelve a intentarlo.");
      setDisabled(false);
    }
  }
  return (
    <Card className="w-full lg:w-min">
      <form onSubmit={submit} className="flex w-full flex-col gap-2">
        {error && <p role="alert" className="text-error-600">{error}</p>}
        <div className="flex items-start justify-between border-b pb-5">
          <div className=" ">
            <h2 className="mb-1 text-[18px] font-semibold">
              Datos básicos
            </h2>
            <p>
              Información del artículo que se guardará en este equipo.
            </p>
          </div>
          <div className="hidden flex-1 justify-end gap-2 md:flex">
            <Actions
              disabled={disabled}
              cancelTo={cancelTo}
              showAddAnother={!isEditMode}
            />
          </div>
        </div>

        
          <FormRow
            rowLabel={"Nombre"}
            className="border-b-0 pb-[10px]"
            required={true}
          >
            <Input
              autoFocus maxLength={140}
              label="Nombre"
              hideLabel
              name="title"
              disabled={disabled}
              
              onChange={(e) => setHeading(e.target.value)}
              className="w-full"
              defaultValue={title || ""}
              required={true}
            />
          </FormRow>
        


        <FormRow rowLabel="Categoría" className="border-b-0 pb-[10px]" required>
          <span className="mb-1 block font-medium lg:hidden">Categoría</span>
          <Select value={category} onValueChange={setCategory} disabled={disabled}>
            <SelectTrigger aria-label="Categoría"><SelectValue /></SelectTrigger>
            <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        </FormRow>
          <FormRow
            rowLabel={"Seguimiento"}
            className="border-b-0 pb-[10px]"
            subHeading={
              trackingMethodHint
            }
            required={true}
          >
            <input type="hidden" name="type" value={selectedAssetType} />
            <TrackingMethodCards
              selectedAssetType={selectedAssetType}
              onSelect={setSelectedAssetType}
              disabled={disabled || isEditMode}
              isEditMode={isEditMode}
            />
            {/* FormRow hides the label column below `lg`, so the hint and
                guide link are repeated here for narrow viewports — same
                pattern as the main-image row's format note. */}
            <p className="mt-2 text-[13px] text-gray-600 lg:hidden">
              {trackingMethodHint}{" "}
              
            </p>
          </FormRow>
        

        <When truthy={isQtyTracked}>
          <div className="flex flex-col gap-2">
            <FormRow
              rowLabel={ASSET_QUANTITY_FIGURE_LABELS.TOTAL}
              className="border-b-0 pb-[10px]"
              subHeading="Total de unidades registradas."
              required={true}
            >
              <Input
                type="number"
                label={ASSET_QUANTITY_FIGURE_LABELS.TOTAL}
                hideLabel
                name="quantity"
                disabled={disabled}
                min={0} max={1000000000}
                step={1}
                className="w-full"
                defaultValue={quantity ?? ""}
                required={true}
                
              />
            </FormRow>

            <FormRow
              rowLabel="Unidad de medida"
              className="border-b-0 pb-[10px]"
              subHeading="Por ejemplo, pares, cajas o piezas."
            >
              <Input
                label="Unidad de medida"
                hideLabel
                name="unitOfMeasure"
                disabled={disabled}
                className="w-full"
                placeholder="Ej. pares"
                defaultValue={unitOfMeasure ?? ""}
              />
            </FormRow>

            <FormRow
              rowLabel="Stock mínimo"
              className="border-b-0 pb-[10px]"
              subHeading="Se marca como bajo cuando la cantidad llega a este mínimo."
            >
              <Input
                type="number"
                label="Stock mínimo"
                hideLabel
                name="minQuantity"
                disabled={disabled}
                // Zero is a real threshold here: "alert me when nothing is
                // left". The schema accepts it, so the browser must too, or
                // constraint validation rejects the value before submit and the
                // bound in the schema is unreachable.
                min={0}
                step={1}
                className="w-full"
                defaultValue={minQuantity ?? ""}
              />
            </FormRow>

            <FormRow
              rowLabel="Tipo de uso"
              className="border-b-0 pb-[10px]"
              subHeading={
                'Indica si el artículo se consume o se devuelve.'
              }
              required={true}
            >
              <ConsumptionTypeSelect key={category}
                initialValue={consumptionType ?? (category === "epp" ? "ONE_WAY" : "TWO_WAY")}
                disabled={disabled}
                error={consumptionTypeError}
                onSelect={() => setConsumptionTypeError(undefined)}
              />
            </FormRow>
          </div>
        </When>


        <FormRow rowLabel="Imagen principal" className="pt-[10px]">
          <div className="flex w-full flex-wrap items-center gap-3">
            <img src={photo || "./static/images/asset-placeholder.jpg"} alt="" className="size-16 rounded border object-cover" />
            <div>
              <label className="cursor-pointer font-medium text-primary-700 focus-within:underline">
                {photo ? "Cambiar imagen" : "Subir imagen"}
                <input type="file" className="sr-only" aria-label="Imagen del artículo" accept="image/png,image/jpeg,image/webp"
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    e.target.value = "";
                    setDisabled(true);
                    try {
                      setPhoto(await readPhoto(file));
                      setError("");
                    } catch {
                      setError("Selecciona una imagen PNG, JPEG o WebP de hasta 4 MB.");
                    } finally {
                      setDisabled(false);
                    }
                  }} />
              </label>
              <p className="text-sm text-gray-500">PNG, JPEG o WebP de hasta 4 MB</p>
              {photo && <Button variant="link-gray" onClick={() => setPhoto(undefined)}>Quitar imagen</Button>}
            </div>
          </div>
        </FormRow>
        <FormRow rowLabel="Descripción" className="border-b-0">
          <Input name="description" label="Descripción" hideLabel inputType="textarea" className="w-full"
            defaultValue={asset?.description} rows={3} maxLength={1000}
            placeholder={category === "epp" ? "Talla, lote, vencimiento…" : category === "andamios" ? "Sistema, medidas, última inspección…" : "Marca, modelo, estado…"} />
        </FormRow>
        <FormRow rowLabel="Código" className="border-b-0 pb-[10px]">
          <Input name="code" label="Código" hideLabel className="w-full" defaultValue={asset?.code} maxLength={80} />
        </FormRow>
        <FormRow rowLabel="Ubicación">
          <Input name="location" label="Ubicación" hideLabel className="w-full" defaultValue={asset?.location ?? "Almacén"} maxLength={100} />
        </FormRow>
        {error && <p role="alert" className="text-error-600">{error}</p>}
        <FormRow className="border-y-0 pb-0 pt-5" rowLabel="">
          <div className="flex flex-1 justify-end gap-2">
            <Actions
              disabled={disabled}
              cancelTo={cancelTo}
              showAddAnother={!isEditMode}
            />
          </div>
        </FormRow>
      </form>
    </Card>
  );
}

const Actions = ({
  disabled,
  cancelTo,
  showAddAnother = true,
}: {
  disabled: boolean;
  /** Already-resolved Cancel destination. Must never be null/undefined —
   * the caller applies the fallback, because `<Button to>` degrades
   * silently (dead button on `undefined`, links to `/` on `null`). */
  cancelTo: string;
  /** "Guardar y añadir otro" submits the form and reloads `/assets/new?` to clear
   * the fields for a second entry. In bulk-create mode it makes no
   * sense — one submit already creates many assets, and the success
   * modal offers the natural follow-up CTAs — so the caller hides it. */
  showAddAnother?: boolean;
}) => (
  <>
    {/* Save button is first in DOM order so Enter key triggers it by default */}
    <Button type="submit" disabled={disabled} className="order-last">
      Guardar
    </Button>

    <ButtonGroup>
      <Button to={cancelTo} variant="secondary" disabled={disabled}>
        Cancelar
      </Button>
      {showAddAnother ? <AddAnother disabled={disabled} /> : null}
    </ButtonGroup>
  </>
);

const AddAnother = ({ disabled }: { disabled: boolean }) => (
  <TooltipProvider delayDuration={100}>
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="submit"
          variant="secondary"
          disabled={disabled}
          name="addAnother"
          value="true"
        >
          Guardar y añadir otro
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        <p className="text-sm">Guardar y registrar otro artículo</p>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

const TRACKING_OPTIONS = [
  {
    value: AssetType.INDIVIDUAL,
    title: ASSET_TYPE_LABELS.INDIVIDUAL,
    description:
      "Una ficha para cada equipo, herramienta o pieza con código propio.",
  },
  {
    value: AssetType.QUANTITY_TRACKED,
    title: ASSET_TYPE_LABELS.QUANTITY_TRACKED,
    description:
      "Una ficha para varias unidades iguales, como guantes, cascos o plataformas.",
  },
] as const;

/**
 * Styled radio-card selector for choosing the asset tracking method.
 * Renders two stacked cards with radio circle, title, and description.
 * When disabled (edit mode), wraps in a tooltip explaining the restriction.
 */
function TrackingMethodCards({
  selectedAssetType,
  onSelect,
  disabled,
  isEditMode,
}: {
  selectedAssetType: AssetType;
  onSelect: (type: AssetType) => void;
  disabled: boolean;
  isEditMode: boolean;
}) {
  const cards = (
    <div className="flex flex-col gap-2">
      {TRACKING_OPTIONS.map((option) => {
        const isSelected = selectedAssetType === option.value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(option.value)}
            className={tw(
              "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
              isSelected
                ? "border-primary-500 bg-primary-25"
                : "border-gray-200 bg-white hover:border-gray-300",
              disabled && "cursor-not-allowed opacity-50"
            )}
          >
            {/* Radio circle indicator */}
            <span
              className={tw(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border-2",
                isSelected ? "border-primary-500" : "border-gray-300"
              )}
            >
              {isSelected && (
                <span className="size-2 rounded-full bg-primary-500" />
              )}
            </span>
            <div className="flex flex-col">
              <span className="text-[14px] font-medium text-gray-900">
                {option.title}
              </span>
              <span className="text-[13px] text-gray-600">
                {option.description}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );

  /* In edit mode, wrap the cards in a tooltip explaining the restriction. */
  if (isEditMode) {
    return (
      <TooltipProvider delayDuration={100}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div>{cards}</div>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <p className="text-sm">
              El tipo de seguimiento se fija al registrar el artículo.
            </p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return cards;
}

/**
 * Label + description pairs for consumption type options.
 *
 * Both halves come from `@shelf/labels`, so this picker and the CSV importer's
 * errors describe a consumption type in the same words.
 */
const CONSUMPTION_OPTIONS = [
  {
    value: ConsumptionType.ONE_WAY,
    label: `${CONSUMPTION_TYPE_LABELS.ONE_WAY}: ${CONSUMPTION_TYPE_DESCRIPTIONS.ONE_WAY}`,
  },
  {
    value: ConsumptionType.TWO_WAY,
    label: `${CONSUMPTION_TYPE_LABELS.TWO_WAY}: ${CONSUMPTION_TYPE_DESCRIPTIONS.TWO_WAY}`,
  },
] as const;

/**
 * Popover-based select for picking the consumption type.
 * Follows the pattern from field-selector.tsx using @radix-ui/react-popover
 * instead of the deprecated DropdownMenu / Select components.
 */
/** Popover-based select for consumption type, following the field-selector pattern.
 *
 * The `initialValue` prop seeds the local selection on mount (uncontrolled
 * after that). Named `initialValue` rather than `defaultValue` deliberately:
 * the prop is NOT a controlled-value default that should sync across
 * re-renders — once the user picks an option, local state owns it. This
 * also silences react-doctor's `no-derived-useState` heuristic (which
 * flags `defaultValue`-named props seeded into useState). */
function ConsumptionTypeSelect({
  initialValue,
  disabled,
  error,
  onSelect,
}: {
  initialValue?: ConsumptionType;
  disabled: boolean;
  error?: string;
  /** Called when a value is selected — used to clear external error state. */
  onSelect?: () => void;
}) {
  const [selected, setSelected] = useState<ConsumptionType | undefined>(
    initialValue
  );
  const [open, setOpen] = useState(false);

  const selectedLabel =
    CONSUMPTION_OPTIONS.find((o) => o.value === selected)?.label ??
    "Selecciona el tipo de uso";

  return (
    <div className="w-full">
      {selected ? (
        <input type="hidden" name="consumptionType" value={selected} />
      ) : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={tw(
              "flex w-full items-center justify-between rounded border bg-white px-3 py-2.5 text-left text-[14px]",
              "focus:border-primary-300 focus:outline-none focus:ring-2 focus:ring-primary-25",
              selected ? "text-gray-900" : "text-gray-500",
              error ? "border-error-300" : "border-gray-300",
              disabled && "cursor-not-allowed opacity-50"
            )}
          >
            <span className="truncate">{selectedLabel}</span>
            <svg
              className="size-4 shrink-0 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </PopoverTrigger>
        <PopoverPortal>
          <PopoverContent
            align="start"
            className="z-[999999] mt-1 w-[var(--radix-popover-trigger-width)] overflow-auto rounded-md border border-gray-200 bg-white py-1 shadow-md"
          >
            {CONSUMPTION_OPTIONS.map((option) => (
              <div
                key={option.value}
                role="option"
                aria-selected={selected === option.value}
                tabIndex={0}
                className={tw(
                  "cursor-pointer px-3 py-2 text-[14px] text-gray-700 hover:bg-gray-50",
                  selected === option.value &&
                    "bg-gray-50 font-medium text-gray-900"
                )}
                onClick={() => {
                  setSelected(option.value);
                  setOpen(false);
                  onSelect?.();
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(option.value);
                    setOpen(false);
                    onSelect?.();
                  }
                }}
              >
                {option.label}
              </div>
            ))}
          </PopoverContent>
        </PopoverPortal>
      </Popover>
      {error ? <p className="mt-1 text-sm text-error-500">{error}</p> : null}
    </div>
  );
}
