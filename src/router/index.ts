import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'
import MainLayout from '../layouts/Main.vue'

const routes: Array<RouteRecordRaw> = [
  {
    path: '/',
    component: MainLayout,
    children: [
      {
        path: '',
        name: 'home',
        component: () => import('../views/HomeView.vue'),
      },
      {
        path: '3d',
        name: '3d',
        component: () => import('../views/3D.vue'),
      },
      {
        path: '2d-2',
        name: '2d-2',
        component: () => import('../views/2D_CHUAN_2.vue'),
      },
    ],
  },
  {
    path: '/test',
    name: 'test',
    component: () => import('../views/TEST.vue'),
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

export default router