<script setup>
import logo from '@/assets/logo.png'
// Component logic can be added here
</script>

<template>
  <el-container class="main-container">
    <el-aside width="200px" class="sidebar md:hidden">
      <div class="p-4">
        <div class="flex gap-2 justify-center items-center mb-4 text-lg font-semibold">
          <div>
            <img :src="logo" alt="logo" class="w-[4rem] h-[4rem]" />
          </div>
          <h2>OTA_WEBCAD</h2>
        </div>
        <nav class="space-y-2">
          <router-link to="/2d-2" class="block px-4 py-2 rounded hover:bg-gray-100">
            Menu 2D
          </router-link>
          <!-- <router-link to="/2d-demo-2" class="block px-4 py-2 rounded hover:bg-gray-100">
            Menu 2D V2
          </router-link> -->
          <router-link to="/3d" class="block px-4 py-2 rounded hover:bg-gray-100">
            Menu 3D
          </router-link>
        </nav>
      </div>
    </el-aside>

    <el-container class="p-xs md:p-0">
      <div class="w-full h-full bg-white text-[#22233b] overflow-hidden">
        <el-main class="h-full">
          <router-view v-slot="{ Component, route }">
            <component :is="Component" :key="route.path" />
          </router-view>
        </el-main>
      </div>
    </el-container>
  </el-container>
</template>
