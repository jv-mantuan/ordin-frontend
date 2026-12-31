/** Same values as the API. `master` implies the others and opens user management. */
export type Permission = 'basic' | 'services' | 'master'

export interface UserDto {
  id: string
  name: string
  email: string
  permissions: Permission[]
  createdAt: string
}
