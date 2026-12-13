import { categories, type Category } from "./collection";

const keys = Object.keys(categories) as Category[];
type Selection = { value: Category | ""; change: (v: Category | "") => void };
export function Categories({ value, change }: Selection) {
  return (
    <div className="categories" role="group" aria-label="Filter games">
      <button aria-pressed={!value} onClick={() => change("")}>
        All
      </button>
      {keys.map((key) => (
        <button
          key={key}
          aria-pressed={value === key}
          onClick={() => change(key)}
        >
          {categories[key]}
        </button>
      ))}
    </div>
  );
}

export function CategoryField({ value, change }: Selection) {
  return (
    <label className="categoryField">
      Category (optional)
      <select
        value={value}
        onChange={(e) => change(e.target.value as Category | "")}
      >
        <option value="">Choose a category</option>
        {keys.map((key) => (
          <option key={key} value={key}>
            {categories[key]}
          </option>
        ))}
      </select>
    </label>
  );
}
