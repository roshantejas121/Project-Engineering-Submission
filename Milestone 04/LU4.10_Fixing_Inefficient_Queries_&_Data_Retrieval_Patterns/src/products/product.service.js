import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

const SELECTABLE_PRODUCT_FIELDS = new Set([
  'id',
  'name',
  'description',
  'price',
  'category',
  'stock',
  'imageUrl',
  'isActive',
  'createdAt',
  'updatedAt',
]);

const SORTABLE_PRODUCT_FIELDS = new Set([
  ...SELECTABLE_PRODUCT_FIELDS,
]);

function validationError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function parsePositiveInteger(value, parameterName, defaultValue) {
  if (value === undefined) return defaultValue;

  if (!/^\d+$/.test(String(value))) {
    throw validationError(`${parameterName} must be a positive integer`);
  }

  const parsedValue = Number(value);
  if (!Number.isSafeInteger(parsedValue) || parsedValue < 1) {
    throw validationError(`${parameterName} must be a positive integer`);
  }

  return parsedValue;
}

function parseFields(fields) {
  if (fields === undefined) return undefined;

  const requestedFields = String(fields)
    .split(',')
    .map((field) => field.trim())
    .filter(Boolean);

  if (requestedFields.length === 0) {
    throw validationError('fields must contain at least one valid product field');
  }

  const invalidFields = requestedFields.filter(
    (field) => !SELECTABLE_PRODUCT_FIELDS.has(field)
  );

  if (invalidFields.length > 0) {
    throw validationError(`Invalid product field(s): ${invalidFields.join(', ')}`);
  }

  return Object.fromEntries(requestedFields.map((field) => [field, true]));
}

function parseSort(query) {
  const sortBy = query.sortBy ?? 'createdAt';
  const order = String(query.order ?? 'desc').toLowerCase();

  if (!SORTABLE_PRODUCT_FIELDS.has(sortBy)) {
    throw validationError(`Invalid sortBy field: ${sortBy}`);
  }

  if (!['asc', 'desc'].includes(order)) {
    throw validationError('order must be either asc or desc');
  }

  return { [sortBy]: order };
}

export async function getProducts(query = {}) {
  const page = parsePositiveInteger(query.page, 'page', 1);
  const limit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT);

  if (limit > MAX_LIMIT) {
    throw validationError(`limit must not exceed ${MAX_LIMIT}`);
  }

  const skip = (page - 1) * limit;
  const orderBy = parseSort(query);
  const select = parseFields(query.fields);

  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      ...(select ? { select } : {}),
      skip,
      take: limit,
      orderBy,
    }),
    prisma.product.count(),
  ]);

  return {
    data: products,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
}

export async function getProductById(id) {
  return prisma.product.findUnique({ where: { id } });
}
