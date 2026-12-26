# IL-5: Add search, filters, sorting and pagination to the todo list

- URL: https://pkhushwala.atlassian.net/browse/IL-5
- Project folder: `projects/todo-api/` (existing)
- Sub-tasks: none
- Comments: none

## Description (verbatim; "8 / 10" is a page number left over from the source)

```
USER STORY  
As a user, I want to search, filter and sort my todos so that I can  
quickly find what needs attention.  
CURRENT BEHAVIOUR  
GET /todos returns every todo in the order they were created.  
EXPECTED BEHAVIOUR  
GET /todos accepts these optional query parameters:

* status: TODO, IN_PROGRESS or DONE
* priority: LOW, MEDIUM or HIGH
* categoryId: todos in that category
* search: text found in the title or description
* overdue: true returns todos with a due date before today (UTC) that  
  are not DONE. false has no effect
* sort: createdAt (default), dueDate or priority
* order: asc (default) or desc
* page: starts at 1, default 1
* limit: 1 to 100, default 20  
  The response is {"data": \[...\], "total": n, "page": n, "limit": n}.  
  total is the number of matching todos across all pages.  
  EXAMPLE  
  GET /todos?status=TODO&priority=HIGH&sort=dueDate&page=1&limit=10  
  ACCEPTANCE CRITERIA  
  AC1. Each filter works alone, and several filters together return only  
  todos that match all of them.  
  AC2. status, priority and search are not case-sensitive.  
  AC3. Priority sorts LOW, MEDIUM, HIGH in asc order.  
  AC4. Todos without a due date come last when sorting by dueDate, in  
  both orders. Ties stay in the order they were created.  
  AC5. Pages return the right todos and the right total. A page past the  
  end returns an empty list.  
  AC6. An invalid value returns 400 with one of these messages:
* Invalid status. Allowed values: TODO, IN_PROGRESS, DONE
* Invalid priority. Allowed values: LOW, MEDIUM, HIGH
* Invalid overdue. Allowed values: true, false
* Invalid sort. Allowed values: createdAt, dueDate, priority
* Invalid order. Allowed values: asc, desc
* Invalid page. Use a number from 1
* Invalid limit. Use a number from 1 to 100  
  AC7. An unknown categoryId returns 200 and an empty list.  
  8 / 10  
  AC8. Automated tests cover AC1 to AC7, and all existing tests pass.  
  OUT OF SCOPE  
  UI changes, saved filters and filtering by several values at once.
```
