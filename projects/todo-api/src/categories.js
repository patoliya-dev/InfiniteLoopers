import { ApiError } from './http.js';
import { categoryName, parseId } from './validate.js';

const toCategory = ({ id, name }) => ({ id: String(id), name });

export function categoryRoutes(db) {
  return [
    {
      method: 'POST',
      path: /^\/categories$/,
      takesBody: true,
      handle({ body }) {
        const name = categoryName(body.name);
        const key = name.toLowerCase();
        if (db.categories.findByKey(key)) throw new ApiError(409, 'Category already exists');
        return { status: 201, payload: toCategory(db.categories.insert(name, key)) };
      },
    },
    {
      method: 'GET',
      path: /^\/categories$/,
      handle: () => ({ status: 200, payload: { data: db.categories.list().map(toCategory) } }),
    },
    {
      method: 'DELETE',
      path: /^\/categories\/([^/]+)$/,
      handle({ params }) {
        const id = parseId(params[0]);
        const notFound = new ApiError(404, 'Category not found');
        if (id === undefined) throw notFound;
        if (db.todos.usesCategory(id)) throw new ApiError(409, 'Category is in use');
        if (!db.categories.remove(id)) throw notFound;
        return { status: 204 };
      },
    },
  ];
}
