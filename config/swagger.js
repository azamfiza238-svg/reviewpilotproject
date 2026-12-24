const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'ReviewPilot API',
    version: '2.0.0',
    description:
      'MERN-stack Google Business Profile review management platform with AI-drafted replies, role-based access control, analytics, and audit logging.'
  },
  servers: [
    {
      url: 'http://localhost:5000',
      description: 'Local Development Server'
    }
  ],
  tags: [
    { name: 'Health', description: 'API health and status' },
    { name: 'Auth', description: 'Authentication and session management' },
    { name: 'Businesses', description: 'Business profiles and AI response settings' },
    { name: 'Reviews', description: 'Review CRUD and AI reply lifecycle' },
    { name: 'Analytics', description: 'Rating and sentiment analytics' },
    { name: 'Notifications', description: 'In-app user notifications' }
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'token',
        description: 'HttpOnly JWT session cookie set on login/register'
      }
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string', example: 'Validation failed' }
        }
      },
      RegisterRequest: {
        type: 'object',
        required: ['name', 'email', 'password'],
        properties: {
          name: { type: 'string', example: 'Ali Raza' },
          email: { type: 'string', format: 'email', example: 'ali@example.com' },
          password: { type: 'string', minLength: 6, example: 'Password123!' }
        }
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'ali@example.com' },
          password: { type: 'string', example: 'Password123!' },
          rememberMe: { type: 'boolean', example: false }
        }
      },
      CreateReviewRequest: {
        type: 'object',
        required: ['businessId', 'authorName', 'rating', 'comment'],
        properties: {
          businessId: { type: 'string', example: '65f1a2b3c4d5e6f7a8b9c0d1' },
          authorName: { type: 'string', example: 'Sarah Khan' },
          rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
          comment: { type: 'string', example: 'Great service and fast turnaround!' }
        }
      },
      EditReplyRequest: {
        type: 'object',
        required: ['editedReplyText'],
        properties: {
          editedReplyText: { type: 'string', example: 'Thank you for your kind feedback!' }
        }
      },
      CreateNotificationRequest: {
        type: 'object',
        required: ['title', 'message'],
        properties: {
          title: { type: 'string', example: 'New 5-star review' },
          message: { type: 'string', example: 'Sarah Khan left a 5-star review.' },
          type: { type: 'string', example: 'new_review' }
        }
      }
    }
  },
  paths: {
    '/': {
      get: {
        tags: ['Health'],
        summary: 'API Health Check',
        responses: {
          200: { description: 'API is healthy and lists available endpoints' }
        }
      }
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new user account',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterRequest' } } }
        },
        responses: {
          201: { description: 'User registered and JWT cookie set' },
          400: { description: 'Validation error or duplicate email', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } }
        }
      }
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in with email and password',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } }
        },
        responses: {
          200: { description: 'Login successful and JWT cookie set' },
          401: { description: 'Invalid credentials' },
          429: { description: 'Too many login attempts' }
        }
      }
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get currently authenticated user',
        security: [{ cookieAuth: [] }],
        responses: {
          200: { description: 'Current user profile' },
          401: { description: 'Not authenticated' }
        }
      }
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Log out and clear session cookie',
        responses: {
          200: { description: 'Logged out successfully' }
        }
      }
    },
    '/api/businesses': {
      get: {
        tags: ['Businesses'],
        summary: 'List businesses owned by the current user',
        security: [{ cookieAuth: [] }],
        responses: {
          200: { description: 'Array of business profiles' },
          401: { description: 'Unauthorized' }
        }
      },
      post: {
        tags: ['Businesses'],
        summary: 'Create a manually entered business profile for the current user',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['businessName'],
                properties: {
                  businessName: { type: 'string' },
                  category: { type: 'string' },
                  address: { type: 'string' },
                  phone: { type: 'string' },
                  website: { type: 'string', format: 'uri' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Business profile created' },
          400: { description: 'Invalid business details' },
          401: { description: 'Unauthorized' }
        }
      }
    },
    '/api/businesses/{id}/settings': {
      get: {
        tags: ['Businesses'],
        summary: 'Get AI response settings for a business',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Response settings returned' },
          400: { description: 'Invalid business ID' },
          403: { description: 'Forbidden (anti-IDOR)' }
        }
      }
    },
    '/api/reviews': {
      get: {
        tags: ['Reviews'],
        summary: 'List reviews with pagination and filters',
        security: [{ cookieAuth: [] }],
        responses: {
          200: { description: 'Paginated reviews list' },
          401: { description: 'Unauthorized' }
        }
      },
      post: {
        tags: ['Reviews'],
        summary: 'Create a review',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateReviewRequest' } } }
        },
        responses: {
          201: { description: 'Review created' },
          400: { description: 'Validation error' }
        }
      }
    },
    '/api/reviews/{id}': {
      get: {
        tags: ['Reviews'],
        summary: 'Get a single review by ID',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Review details' },
          400: { description: 'Invalid MongoDB ID' },
          403: { description: 'Forbidden (anti-IDOR)' },
          404: { description: 'Review not found' }
        }
      },
      delete: {
        tags: ['Reviews'],
        summary: 'Delete a review by ID',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Review deleted' },
          403: { description: 'Forbidden' }
        }
      }
    },
    '/api/reviews/{id}/generate-reply': {
      post: {
        tags: ['Reviews'],
        summary: 'Generate an AI reply draft for a review',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'AI reply generated' }
        }
      }
    },
    '/api/reviews/{id}/edit-reply': {
      patch: {
        tags: ['Reviews'],
        summary: 'Edit the reply draft for a review',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/EditReplyRequest' } } }
        },
        responses: {
          200: { description: 'Reply draft updated' },
          400: { description: 'Missing editedReplyText' }
        }
      }
    },
    '/api/reviews/{id}/approve': {
      patch: {
        tags: ['Reviews'],
        summary: 'Approve a review reply before sending',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Reply approved' }
        }
      }
    },
    '/api/reviews/{id}/send': {
      patch: {
        tags: ['Reviews'],
        summary: 'Publish an approved reply to Google Business Profile',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Reply published' },
          400: { description: 'Reply must be approved first' },
          409: { description: 'Google Business Profile not connected' }
        }
      }
    },
    '/api/analytics': {
      get: {
        tags: ['Analytics'],
        summary: 'Get global analytics overview across all user businesses',
        security: [{ cookieAuth: [] }],
        responses: {
          200: { description: 'Analytics overview' }
        }
      }
    },
    '/api/analytics/{businessId}': {
      get: {
        tags: ['Analytics'],
        summary: 'Get analytics for a specific business',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'businessId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Business analytics' },
          400: { description: 'Invalid business ID' }
        }
      }
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        summary: 'List user notifications',
        security: [{ cookieAuth: [] }],
        responses: {
          200: { description: 'List of notifications' }
        }
      },
      post: {
        tags: ['Notifications'],
        summary: 'Create a notification',
        security: [{ cookieAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/CreateNotificationRequest' } } }
        },
        responses: {
          201: { description: 'Notification created' }
        }
      }
    },
    '/api/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'],
        summary: 'Mark a notification as read',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Notification marked as read' }
        }
      }
    }
  }
};

module.exports = swaggerSpec;
