<!-- The exported code uses Tailwind CSS. Install Tailwind CSS in your dev environment to ensure all styles work. -->

<template>
  <div class="w-full min-h-screen bg-gradient-to-br from-purple-100 via-blue-50 to-indigo-100">
    <!-- Sidebar -->
    <div
      class="fixed top-0 left-0 z-50 w-[25rem] h-full text-white transition-transform duration-300 bg-gray-800 shadow-2xl"
      :class="{ '-translate-x-full': !sidebarOpen }"
    >
      <div class="p-4">
        <div class="flex items-center mb-8 space-x-3">
          <div
            class="flex items-center justify-center w-10 h-10 rounded-lg bg-gradient-to-r from-blue-500 to-purple-500"
          >
            <el-icon size="20"><TrendCharts /></el-icon>
          </div>
          <h1 class="text-xl font-bold">Interly</h1>
        </div>

        <nav class="space-y-1">
          <div class="mb-3 text-xs tracking-wider text-gray-400 uppercase">Main</div>
          <a
            href="#"
            :class="
              activeMenu === 'dashboard'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:bg-gray-700'
            "
            class="flex items-center px-4 py-3 space-x-3 transition-colors rounded-lg"
            @click="activeMenu = 'dashboard'"
          >
            <el-icon><House /></el-icon>
            <span>Dashboard</span>
          </a>
          <a
            href="#"
            :class="
              activeMenu === 'reports'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:bg-gray-700'
            "
            class="flex items-center px-4 py-3 space-x-3 transition-colors rounded-lg"
            @click="activeMenu = 'reports'"
          >
            <el-icon><Document /></el-icon>
            <span>Báo Cáo</span>
          </a>
          <a
            href="#"
            :class="
              activeMenu === 'projects'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:bg-gray-700'
            "
            class="flex items-center px-4 py-3 space-x-3 transition-colors rounded-lg"
            @click="activeMenu = 'projects'"
          >
            <el-icon><Folder /></el-icon>
            <span>Dự Án</span>
          </a>
          <a
            href="#"
            :class="
              activeMenu === 'analytics'
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:bg-gray-700'
            "
            class="flex items-center px-4 py-3 space-x-3 transition-colors rounded-lg"
            @click="activeMenu = 'analytics'"
          >
            <el-icon><DataAnalysis /></el-icon>
            <span>Thống Kê</span>
          </a>

          <div class="mt-6 mb-3 text-xs tracking-wider text-gray-400 uppercase">Management</div>
          <a
            href="#"
            class="flex items-center px-4 py-3 space-x-3 text-gray-300 transition-colors rounded-lg hover:bg-gray-700"
          >
            <el-icon><User /></el-icon>
            <span>Nhân Viên</span>
          </a>
          <a
            href="#"
            class="flex items-center px-4 py-3 space-x-3 text-gray-300 transition-colors rounded-lg hover:bg-gray-700"
          >
            <el-icon><Setting /></el-icon>
            <span>Cài Đặt</span>
          </a>
        </nav>
      </div>

      <!-- User Profile at bottom -->
      <div class="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-700">
        <div class="flex items-center space-x-3">
          <el-avatar :size="40" class="bg-blue-500">
            <el-icon><User /></el-icon>
          </el-avatar>
          <div class="flex-1">
            <p class="text-sm font-medium">{{ currentUser.name }}</p>
            <p class="text-xs text-gray-400">{{ currentUser.email }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Main Content -->
    <div class="transition-all duration-300" :class="sidebarOpen ? 'ml-[25rem]' : 'ml-0'">
      <!-- Header -->
      <header class="p-4 border-b shadow-sm bg-white/80 backdrop-blur-sm border-white/20">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-4">
            <el-button type="text" @click="sidebarOpen = !sidebarOpen">
              <el-icon size="20"><Menu /></el-icon>
            </el-button>
            <div>
              <h1 class="text-2xl font-semibold text-gray-800">
                👋 Hello, {{ currentUser.name }}!
              </h1>
              <p class="text-sm text-gray-600">
                {{ getCurrentDateString() }}
              </p>
            </div>
          </div>

          <div class="flex items-center space-x-4">
            <el-input
              v-model="searchQuery"
              placeholder="Tìm kiếm báo cáo..."
              prefix-icon="Search"
              class="w-64"
              size="large"
            />
            <el-button type="primary" size="large" @click="showNewReportForm = true">
              <el-icon class="mr-2"><Plus /></el-icon>
              <span>Tạo Báo Cáo</span>
            </el-button>
          </div>
        </div>
      </header>

      <!-- Dashboard Content -->
      <main class="p-6" v-if="activeMenu === 'dashboard'">
        <!-- Stats Cards -->
        <div class="grid grid-cols-4 gap-6 mb-8">
          <div
            class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
          >
            <div class="flex items-center justify-between">
              <div>
                <p class="mb-1 text-sm text-gray-600">Tổng Báo Cáo</p>
                <p class="text-3xl font-bold text-gray-800">
                  {{ reports.length }}
                </p>
                <p class="mt-1 text-xs text-green-600">↗ +{{ getThisWeekReports() }} tuần này</p>
              </div>
              <div class="p-3 bg-blue-100 rounded-xl">
                <el-icon size="24" class="text-blue-600"><Document /></el-icon>
              </div>
            </div>
          </div>

          <div
            class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
          >
            <div class="flex items-center justify-between">
              <div>
                <p class="mb-1 text-sm text-gray-600">Tổng Giờ Làm</p>
                <p class="text-3xl font-bold text-gray-800">
                  {{ getTotalHoursAllReports() }}
                </p>
                <p class="mt-1 text-xs text-green-600">↗ +{{ getThisWeekHours() }}h tuần này</p>
              </div>
              <div class="p-3 bg-green-100 rounded-xl">
                <el-icon size="24" class="text-green-600"><Timer /></el-icon>
              </div>
            </div>
          </div>

          <div
            class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
          >
            <div class="flex items-center justify-between">
              <div>
                <p class="mb-1 text-sm text-gray-600">Dự Án Hoạt Động</p>
                <p class="text-3xl font-bold text-gray-800">
                  {{ getActiveProjects() }}
                </p>
                <p class="mt-1 text-xs text-blue-600">{{ projects.length }} tổng cộng</p>
              </div>
              <div class="p-3 bg-purple-100 rounded-xl">
                <el-icon size="24" class="text-purple-600"><Folder /></el-icon>
              </div>
            </div>
          </div>

          <div
            class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
          >
            <div class="flex items-center justify-between">
              <div>
                <p class="mb-1 text-sm text-gray-600">Hiệu Suất</p>
                <p class="text-3xl font-bold text-gray-800">{{ getEfficiency() }}%</p>
                <p class="mt-1 text-xs text-green-600">Xuất sắc</p>
              </div>
              <div class="p-3 bg-orange-100 rounded-xl">
                <el-icon size="24" class="text-orange-600"><TrendCharts /></el-icon>
              </div>
            </div>
          </div>
        </div>

        <!-- Main Content Area -->
        <div class="grid grid-cols-3 gap-8">
          <!-- Reports Section -->
          <div class="col-span-2 space-y-6">
            <!-- Quick Actions -->
            <div
              class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
            >
              <h3 class="mb-4 text-lg font-semibold text-gray-800">Thao Tác Nhanh</h3>
              <div class="flex flex-wrap gap-3">
                <el-button type="primary" @click="showNewReportForm = true">
                  <el-icon class="mr-2"><Plus /></el-icon>
                  <span>Tạo Báo Cáo</span>
                </el-button>
                <el-button type="success" @click="exportData">
                  <el-icon class="mr-2"><Download /></el-icon>
                  <span>Xuất Excel</span>
                </el-button>
                <el-button type="warning" @click="showStatsDialog = true">
                  <el-icon class="mr-2"><DataAnalysis /></el-icon>
                  <span>Thống Kê Chi Tiết</span>
                </el-button>
              </div>
            </div>

            <!-- Recent Reports -->
            <div class="border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20">
              <div class="p-6 border-b border-gray-200">
                <div class="flex items-center justify-between">
                  <h3 class="text-lg font-semibold text-gray-800">Báo Cáo Gần Đây</h3>
                  <div>
                    <el-date-picker
                      v-model="dateRange"
                      type="daterange"
                      range-separator="đến"
                      start-placeholder="Từ ngày"
                      end-placeholder="Đến ngày"
                      format="DD/MM/YYYY"
                      value-format="YYYY-MM-DD"
                      size="small"
                      @change="handleDateRangeChange"
                    />
                  </div>
                </div>
              </div>

              <div class="p-6">
                <el-collapse v-if="filteredReports.length > 0" accordion>
                  <el-collapse-item
                    v-for="(report, index) in paginatedReports"
                    :key="index"
                    :name="index"
                  >
                    <template #title>
                      <div class="flex items-center justify-between w-full pr-4">
                        <div class="flex items-center space-x-4">
                          <span class="text-lg font-medium">{{ formatDate(report.date) }}</span>
                          <el-tag type="info" size="small">{{ report.tasks.length }} việc</el-tag>
                          <el-tag type="success" size="small">{{ getTotalHours(report) }}h</el-tag>
                        </div>
                        <div class="text-sm text-gray-500">
                          {{ getDayOfWeek(report.date) }}
                        </div>
                      </div>
                    </template>

                    <el-table :data="report.tasks" stripe>
                      <el-table-column label="Dự Án" min-width="120">
                        <template #default="scope">
                          <el-tag :type="getProjectTagType(scope.row.project)">
                            {{ getProjectName(scope.row.project) }}
                          </el-tag>
                        </template>
                      </el-table-column>
                      <el-table-column prop="hours" label="Giờ" width="80" />
                      <el-table-column
                        prop="description"
                        label="Mô Tả"
                        min-width="250"
                        show-overflow-tooltip
                      />
                      <el-table-column label="Thao Tác" width="120">
                        <template #default="scope">
                          <div class="flex space-x-2">
                            <el-button
                              type="primary"
                              size="small"
                              text
                              @click="editTask(report, scope.$index)"
                            >
                              <el-icon><Edit /></el-icon>
                            </el-button>
                            <el-button
                              type="danger"
                              size="small"
                              text
                              @click="deleteTask(report, scope.$index)"
                            >
                              <el-icon><Delete /></el-icon>
                            </el-button>
                          </div>
                        </template>
                      </el-table-column>
                    </el-table>
                  </el-collapse-item>
                </el-collapse>

                <div v-else class="py-12 text-center">
                  <el-empty description="Chưa có báo cáo nào" />
                  <el-button type="primary" class="mt-4" @click="showNewReportForm = true">
                    Tạo báo cáo đầu tiên
                  </el-button>
                </div>

                <!-- Pagination -->
                <div v-if="filteredReports.length > 0" class="flex justify-center mt-6">
                  <el-pagination
                    v-model:current-page="currentPage"
                    :page-size="pageSize"
                    layout="prev, pager, next"
                    :total="filteredReports.length"
                    @current-change="handleCurrentChange"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- Sidebar Content -->
          <div class="space-y-6">
            <!-- Project Statistics -->
            <div
              class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
            >
              <h3 class="mb-4 text-lg font-semibold text-gray-800">Thống Kê Dự Án</h3>
              <div class="space-y-4">
                <div
                  v-for="stat in projectStats"
                  :key="stat.project"
                  class="flex items-center justify-between text-black"
                >
                  <div class="flex items-center space-x-3">
                    <div
                      class="w-3 h-3 rounded-full"
                      :style="{ backgroundColor: stat.color }"
                    ></div>
                    <span class="text-sm font-medium">{{ stat.name }}</span>
                  </div>
                  <div class="text-right">
                    <div class="text-sm font-semibold">{{ stat.totalHours }}h</div>
                    <div class="text-xs text-gray-500">{{ stat.percentage }}%</div>
                  </div>
                </div>
              </div>

              <!-- Chart Container -->
              <div ref="chartContainer" class="w-full h-48 mt-6"></div>
            </div>

            <!-- Weekly Progress -->
            <div
              class="p-6 border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20"
            >
              <h3 class="mb-4 text-lg font-semibold text-gray-800">Tiến Độ Tuần</h3>
              <div class="space-y-3 text-black">
                <div
                  v-for="day in getWeeklyProgress()"
                  :key="day.date"
                  class="flex items-center justify-between"
                >
                  <span class="text-sm">{{ day.dayName }}</span>
                  <div class="flex items-center space-x-2">
                    <div class="w-20 h-2 bg-gray-200 rounded-full">
                      <div
                        class="h-2 bg-blue-500 rounded-full"
                        :style="{ width: day.percentage + '%' }"
                      ></div>
                    </div>
                    <span class="w-8 text-xs text-gray-600">{{ day.hours }}h</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <!-- Projects Content -->
      <main class="p-6" v-if="activeMenu === 'projects'">
        <div class="mb-6">
          <div class="flex items-center justify-between">
            <h2 class="text-2xl font-semibold text-gray-800">Quản Lý Dự Án</h2>
            <el-button type="primary" @click="showNewProjectForm = true">
              <el-icon class="mr-2"><Plus /></el-icon>
              <span>Thêm Dự Án</span>
            </el-button>
          </div>
        </div>

        <!-- Projects List -->
        <div class="border shadow-lg bg-white/80 backdrop-blur-sm rounded-2xl border-white/20">
          <div class="p-6">
            <el-table :data="projects" stripe>
              <el-table-column label="Tên Dự Án" min-width="200">
                <template #default="scope">
                  <div class="flex items-center">
                    <div
                      class="w-4 h-4 mr-3 rounded-full"
                      :style="{ backgroundColor: scope.row.color }"
                    ></div>
                    <span class="font-medium">{{ scope.row.label }}</span>
                  </div>
                </template>
              </el-table-column>
              <el-table-column prop="value" label="Mã Dự Án" width="150" />
              <el-table-column label="Màu Sắc" width="120">
                <template #default="scope">
                  <div
                    class="w-8 h-8 border border-gray-300 rounded-lg"
                    :style="{ backgroundColor: scope.row.color }"
                  ></div>
                </template>
              </el-table-column>
              <el-table-column label="Tổng Giờ" width="120">
                <template #default="scope">
                  <span>{{ getProjectTotalHours(scope.row.value) }}h</span>
                </template>
              </el-table-column>
              <el-table-column label="Số Task" width="100">
                <template #default="scope">
                  <span>{{ getProjectTaskCount(scope.row.value) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="Thao Tác" width="120">
                <template #default="scope">
                  <div class="flex space-x-2">
                    <el-button type="primary" size="small" text @click="editProject(scope.row)">
                      <el-icon><Edit /></el-icon>
                    </el-button>
                    <el-button
                      type="danger"
                      size="small"
                      text
                      @click="deleteProject(scope.row)"
                      :disabled="!canDeleteProject(scope.row.value)"
                    >
                      <el-icon><Delete /></el-icon>
                    </el-button>
                  </div>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </div>
      </main>
    </div>

    <!-- New Report Dialog -->
    <el-dialog v-model="showNewReportForm" title="Tạo Báo Cáo Mới" width="600px" destroy-on-close>
      <div class="space-y-4">
        <div>
          <label class="block mb-2 text-sm font-medium text-gray-700">Ngày báo cáo</label>
          <el-date-picker
            v-model="newReport.date"
            type="date"
            placeholder="Chọn ngày"
            format="DD/MM/YYYY"
            value-format="YYYY-MM-DD"
            class="w-full"
          />
        </div>

        <div
          v-for="(task, index) in newReport.tasks"
          :key="index"
          class="p-4 border border-gray-200 rounded-lg bg-gray-50"
        >
          <div class="space-y-4">
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="block mb-1 text-sm font-medium text-gray-700">Dự án</label>
                <el-select v-model="task.project" placeholder="Chọn dự án" class="w-full">
                  <el-option
                    v-for="project in projects"
                    :key="project.value"
                    :label="project.label"
                    :value="project.value"
                  />
                </el-select>
              </div>
              <div>
                <label class="block mb-1 text-sm font-medium text-gray-700">Số giờ</label>
                <el-input-number
                  v-model="task.hours"
                  :min="0"
                  :max="24"
                  :step="0.25"
                  :precision="2"
                  class="w-full"
                />
              </div>
            </div>
            <div>
              <label class="block mb-1 text-sm font-medium text-gray-700">Mô tả công việc</label>
              <el-input
                v-model="task.description"
                type="textarea"
                placeholder="Nhập mô tả chi tiết công việc"
                :rows="3"
                class="w-full"
              />
            </div>
            <div class="flex justify-end" v-if="newReport.tasks.length > 1">
              <el-button type="danger" size="small" text @click="removeTask(index)">
                <el-icon><Delete /></el-icon>
                <span>Xóa</span>
              </el-button>
            </div>
          </div>
        </div>

        <div class="flex justify-between pt-4">
          <el-button type="primary" plain @click="addTask">
            <el-icon class="mr-1"><Plus /></el-icon>
            <span>Thêm Công Việc</span>
          </el-button>
          <div class="space-x-2">
            <el-button @click="showNewReportForm = false">Hủy</el-button>
            <el-button type="success" @click="saveReport">
              <el-icon class="mr-1"><Check /></el-icon>
              <span>Lưu Báo Cáo</span>
            </el-button>
          </div>
        </div>
      </div>
    </el-dialog>

    <!-- New Project Dialog -->
    <el-dialog
      v-model="showNewProjectForm"
      :title="editingProject ? 'Chỉnh Sửa Dự Án' : 'Thêm Dự Án Mới'"
      width="500px"
      destroy-on-close
    >
      <div class="space-y-4">
        <div>
          <label class="block mb-2 text-sm font-medium text-gray-700">Tên dự án</label>
          <el-input v-model="newProject.label" placeholder="Nhập tên dự án" class="w-full" />
        </div>

        <div>
          <label class="block mb-2 text-sm font-medium text-gray-700">Mã dự án</label>
          <el-input
            v-model="newProject.value"
            placeholder="Nhập mã dự án (không dấu, không khoảng trắng)"
            class="w-full"
            :disabled="editingProject !== null"
          />
        </div>

        <div>
          <label class="block mb-2 text-sm font-medium text-gray-700">Màu sắc</label>
          <div class="flex items-center space-x-4">
            <el-color-picker v-model="newProject.color" />
            <div class="flex space-x-2">
              <div
                v-for="color in presetColors"
                :key="color"
                @click="newProject.color = color"
                class="w-8 h-8 border-2 border-gray-300 rounded-lg cursor-pointer hover:border-gray-400"
                :class="{ '!border-gray-600': newProject.color === color }"
                :style="{ backgroundColor: color }"
              ></div>
            </div>
          </div>
        </div>

        <div class="flex justify-end pt-4 space-x-2">
          <el-button @click="cancelProjectForm">Hủy</el-button>
          <el-button type="primary" @click="saveProject">
            <el-icon class="mr-1"><Check /></el-icon>
            <span>{{ editingProject ? 'Cập Nhật' : 'Thêm Dự Án' }}</span>
          </el-button>
        </div>
      </div>
    </el-dialog>

    <!-- Stats Dialog -->
    <el-dialog v-model="showStatsDialog" title="Thống Kê Chi Tiết" width="80%" destroy-on-close>
      <el-table :data="projectStats" stripe>
        <el-table-column label="Dự Án" min-width="150">
          <template #default="scope">
            <div class="flex items-center">
              <div
                class="w-3 h-3 mr-2 rounded-full"
                :style="{ backgroundColor: scope.row.color }"
              ></div>
              <span>{{ scope.row.name }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="totalHours" label="Tổng Giờ" width="120" />
        <el-table-column prop="taskCount" label="Số Công Việc" width="120" />
        <el-table-column prop="avgHoursPerTask" label="TB Giờ/Việc" width="120" />
        <el-table-column label="Phần Trăm" width="200">
          <template #default="scope">
            <div class="flex items-center space-x-2">
              <span class="w-12">{{ scope.row.percentage }}%</span>
              <div class="flex-1 h-2 bg-gray-200 rounded-full">
                <div
                  class="h-2 rounded-full"
                  :style="{ width: scope.row.percentage + '%', backgroundColor: scope.row.color }"
                ></div>
              </div>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed, nextTick, watch } from 'vue'
import {
  Calendar,
  Plus,
  Close,
  Check,
  Delete,
  Edit,
  Download,
  Menu,
  House,
  Document,
  Folder,
  DataAnalysis,
  User,
  Setting,
  TrendCharts,
  Timer,
  Search,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import * as echarts from 'echarts'

// State management
const sidebarOpen = ref(true)
const activeMenu = ref('dashboard')
const searchQuery = ref('')
const showNewReportForm = ref(false)
const showNewProjectForm = ref(false)
const showStatsDialog = ref(false)
const dateRange = ref(null)
const currentPage = ref(1)
const pageSize = ref(5)
const chartContainer = ref(null)
let chart = null

// Project management
const editingProject = ref(null)
const presetColors = [
  '#67C23A',
  '#E6A23C',
  '#F56C6C',
  '#909399',
  '#3B82F6',
  '#8B5CF6',
  '#EF4444',
  '#10B981',
]

// User data
const currentUser = reactive({
  name: 'Đĩnh PL',
  email: 'dinhpl@onetech.vn',
})

// Projects data - Load from localStorage or use default
const projects = reactive(JSON.parse(localStorage.getItem('workProjects') || '[]'))
// Save projects to localStorage
const saveProjectsToLocalStorage = () => {
  localStorage.setItem('workProjects', JSON.stringify(projects))
}
// Initialize with default projects if empty
if (projects.length === 0) {
  projects.push(
    { value: 'housingstaff', label: 'HousingStaff', color: '#67C23A' },
    { value: 'myprecious', label: 'My-Precious', color: '#E6A23C' },
    { value: 'novelty', label: 'Novelty', color: '#F56C6C' },
    { value: 'other', label: 'Other', color: '#909399' },
  )
  saveProjectsToLocalStorage()
}

// Reports data - Load from localStorage or use default
const reports = reactive(JSON.parse(localStorage.getItem('workReports') || '[]'))

// New project form
const newProject = reactive({
  value: '',
  label: '',
  color: '#67C23A',
})

// Save reports to localStorage
const saveToLocalStorage = () => {
  localStorage.setItem('workReports', JSON.stringify(reports))
}

// Initialize with sample data if empty
if (reports.length === 0) {
  reports.push(
    {
      date: '2025-06-16',
      tasks: [
        {
          project: 'housingstaff',
          hours: 4.5,
          description: 'Phát triển tính năng đăng ký người dùng mới',
        },
        { project: 'myprecious', hours: 2, description: 'Họp với khách hàng về yêu cầu mới' },
        { project: 'housingstaff', hours: 1.5, description: 'Fix lỗi giao diện trên mobile' },
      ],
    },
    {
      date: '2025-06-15',
      tasks: [
        { project: 'novelty', hours: 3.25, description: 'Thiết kế database schema' },
        { project: 'housingstaff', hours: 4, description: 'Tối ưu hiệu suất trang chủ' },
        { project: 'other', hours: 1, description: 'Đào tạo nhân viên mới' },
      ],
    },
    {
      date: '2025-06-14',
      tasks: [
        { project: 'housingstaff', hours: 4.5, description: 'Tích hợp API thanh toán' },
        { project: 'myprecious', hours: 1.25, description: 'Code review cho team' },
        { project: 'other', hours: 1.25, description: 'Họp team hàng tuần' },
      ],
    },
  )
  saveToLocalStorage()
}

// New report form
const newReport = reactive({
  date: new Date().toISOString().split('T')[0],
  tasks: [{ project: '', hours: 0, description: '' }],
})

// Watch for changes and save to localStorage
watch(
  reports,
  () => {
    saveToLocalStorage()
  },
  { deep: true },
)

watch(
  projects,
  () => {
    saveProjectsToLocalStorage()
  },
  { deep: true },
)

// Computed properties
const filteredReports = computed(() => {
  let filtered = [...reports]

  if (dateRange.value && dateRange.value.length === 2) {
    const [startDate, endDate] = dateRange.value
    filtered = filtered.filter((report) => {
      return report.date >= startDate && report.date <= endDate
    })
  }

  if (searchQuery.value) {
    filtered = filtered.filter((report) => {
      return report.tasks.some(
        (task) =>
          task.description.toLowerCase().includes(searchQuery.value.toLowerCase()) ||
          getProjectName(task.project).toLowerCase().includes(searchQuery.value.toLowerCase()),
      )
    })
  }

  return filtered.sort((a, b) => new Date(b.date) - new Date(a.date))
})

const paginatedReports = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  return filteredReports.value.slice(start, end)
})

const projectStats = computed(() => {
  const stats = {}
  const colors = ['#67C23A', '#E6A23C', '#F56C6C', '#909399']

  // Initialize stats
  projects.forEach((project, index) => {
    stats[project.value] = {
      project: project.value,
      name: project.label,
      totalHours: 0,
      taskCount: 0,
      color: project.color || colors[index % colors.length],
    }
  })

  // Calculate stats from filtered reports
  filteredReports.value.forEach((report) => {
    report.tasks.forEach((task) => {
      if (stats[task.project]) {
        stats[task.project].totalHours += task.hours
        stats[task.project].taskCount += 1
      }
    })
  })

  const totalHours = Object.values(stats).reduce((sum, stat) => sum + stat.totalHours, 0)

  return Object.values(stats)
    .map((stat) => ({
      ...stat,
      totalHours: parseFloat(stat.totalHours.toFixed(2)),
      percentage:
        totalHours > 0 ? parseFloat(((stat.totalHours / totalHours) * 100).toFixed(1)) : 0,
      avgHoursPerTask:
        stat.taskCount > 0 ? parseFloat((stat.totalHours / stat.taskCount).toFixed(2)) : 0,
    }))
    .sort((a, b) => b.totalHours - a.totalHours)
})

// Project management methods
const getProjectTotalHours = (projectValue) => {
  return reports
    .reduce((total, report) => {
      return (
        total +
        report.tasks
          .filter((task) => task.project === projectValue)
          .reduce((sum, task) => sum + task.hours, 0)
      )
    }, 0)
    .toFixed(1)
}

const getProjectTaskCount = (projectValue) => {
  return reports.reduce((total, report) => {
    return total + report.tasks.filter((task) => task.project === projectValue).length
  }, 0)
}

const canDeleteProject = (projectValue) => {
  return getProjectTaskCount(projectValue) === 0
}

const resetProjectForm = () => {
  newProject.value = ''
  newProject.label = ''
  newProject.color = '#67C23A'
  editingProject.value = null
}

const cancelProjectForm = () => {
  showNewProjectForm.value = false
  resetProjectForm()
}

const saveProject = () => {
  if (!newProject.label.trim() || !newProject.value.trim()) {
    ElMessage.error('Vui lòng điền đầy đủ thông tin dự án')
    return
  }

  // Check for duplicate project value (except when editing)
  const existingProject = projects.find((p) => p.value === newProject.value.trim())
  if (existingProject && !editingProject.value) {
    ElMessage.error('Mã dự án đã tồn tại')
    return
  }

  if (editingProject.value) {
    // Update existing project
    const index = projects.findIndex((p) => p.value === editingProject.value.value)
    if (index !== -1) {
      projects[index].label = newProject.label.trim()
      projects[index].color = newProject.color
      ElMessage.success('Đã cập nhật dự án thành công')
    }
  } else {
    // Add new project
    projects.push({
      value: newProject.value.trim().toLowerCase().replace(/\s+/g, ''),
      label: newProject.label.trim(),
      color: newProject.color,
    })
    ElMessage.success('Đã thêm dự án thành công')
  }

  showNewProjectForm.value = false
  resetProjectForm()

  nextTick(() => {
    updateChart()
  })
}

const editProject = (project) => {
  editingProject.value = project
  newProject.value = project.value
  newProject.label = project.label
  newProject.color = project.color
  showNewProjectForm.value = true
}

const deleteProject = (project) => {
  if (!canDeleteProject(project.value)) {
    ElMessage.error('Không thể xóa dự án đã có báo cáo')
    return
  }

  ElMessageBox.confirm(`Bạn có chắc chắn muốn xóa dự án "${project.label}"?`, 'Xác nhận xóa', {
    confirmButtonText: 'Xóa',
    cancelButtonText: 'Hủy',
    type: 'warning',
  })
    .then(() => {
      const index = projects.findIndex((p) => p.value === project.value)
      if (index !== -1) {
        projects.splice(index, 1)
        ElMessage.success('Đã xóa dự án thành công')
        nextTick(() => {
          updateChart()
        })
      }
    })
    .catch(() => {})
}

// Methods
const getCurrentDateString = () => {
  return new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

const formatDate = (dateString) => {
  if (!dateString) return ''
  const date = new Date(dateString)
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

const getDayOfWeek = (dateString) => {
  const date = new Date(dateString)
  return date.toLocaleDateString('vi-VN', { weekday: 'long' })
}

const getTotalHours = (report) => {
  return report.tasks.reduce((sum, task) => sum + task.hours, 0).toFixed(2)
}

const getTotalHoursAllReports = () => {
  return reports
    .reduce((total, report) => {
      return total + report.tasks.reduce((sum, task) => sum + task.hours, 0)
    }, 0)
    .toFixed(1)
}

const getThisWeekReports = () => {
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)
  return reports.filter((report) => new Date(report.date) >= weekAgo).length
}

const getThisWeekHours = () => {
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)
  return reports
    .filter((report) => new Date(report.date) >= weekAgo)
    .reduce((total, report) => total + report.tasks.reduce((sum, task) => sum + task.hours, 0), 0)
    .toFixed(1)
}

const getActiveProjects = () => {
  const activeProjects = new Set()
  reports.forEach((report) => {
    report.tasks.forEach((task) => {
      activeProjects.add(task.project)
    })
  })
  return activeProjects.size
}

const getEfficiency = () => {
  const totalDays = reports.length
  const avgHoursPerDay = totalDays > 0 ? parseFloat(getTotalHoursAllReports()) / totalDays : 0
  return Math.min(100, Math.round((avgHoursPerDay / 8) * 100))
}

const getWeeklyProgress = () => {
  const days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
  const today = new Date()
  const weekProgress = []

  for (let i = 6; i >= 0; i--) {
    const date = new Date(today)
    date.setDate(date.getDate() - i)
    const dateString = date.toISOString().split('T')[0]

    const report = reports.find((r) => r.date === dateString)
    const hours = report ? report.tasks.reduce((sum, task) => sum + task.hours, 0) : 0

    weekProgress.push({
      date: dateString,
      dayName: days[date.getDay() === 0 ? 6 : date.getDay() - 1],
      hours: hours.toFixed(1),
      percentage: Math.min(100, (hours / 8) * 100),
    })
  }

  return weekProgress
}

const getProjectName = (projectValue) => {
  const project = projects.find((p) => p.value === projectValue)
  return project ? project.label : projectValue
}

const getProjectTagType = (projectValue) => {
  const types = {
    housingstaff: 'success',
    myprecious: 'warning',
    novelty: 'danger',
    other: 'info',
  }
  return types[projectValue] || 'info'
}

const addTask = () => {
  newReport.tasks.push({ project: '', hours: 0, description: '' })
}

const removeTask = (index) => {
  newReport.tasks.splice(index, 1)
}

const saveReport = () => {
  if (
    !newReport.date ||
    newReport.tasks.some((task) => !task.project || task.hours <= 0 || !task.description)
  ) {
    ElMessage.error('Vui lòng điền đầy đủ thông tin cho tất cả các công việc')
    return
  }

  const existingReportIndex = reports.findIndex((r) => r.date === newReport.date)

  if (existingReportIndex >= 0) {
    reports[existingReportIndex].tasks.push(...JSON.parse(JSON.stringify(newReport.tasks)))
  } else {
    reports.unshift(JSON.parse(JSON.stringify(newReport)))
  }

  // Reset form
  newReport.tasks = [{ project: '', hours: 0, description: '' }]
  newReport.date = new Date().toISOString().split('T')[0]
  showNewReportForm.value = false

  nextTick(() => {
    updateChart()
  })

  ElMessage.success('Đã lưu báo cáo thành công')
}

const editTask = (report, taskIndex) => {
  const task = report.tasks[taskIndex]
  ElMessageBox.prompt('Chỉnh sửa mô tả công việc', 'Chỉnh sửa', {
    confirmButtonText: 'Lưu',
    cancelButtonText: 'Hủy',
    inputValue: task.description,
    inputType: 'textarea',
  })
    .then(({ value }) => {
      task.description = value
      ElMessage.success('Đã cập nhật thành công')
    })
    .catch(() => {})
}

const deleteTask = (report, taskIndex) => {
  ElMessageBox.confirm('Bạn có chắc chắn muốn xóa công việc này?', 'Xác nhận xóa', {
    confirmButtonText: 'Xóa',
    cancelButtonText: 'Hủy',
    type: 'warning',
  })
    .then(() => {
      report.tasks.splice(taskIndex, 1)

      if (report.tasks.length === 0) {
        const reportIndex = reports.findIndex((r) => r.date === report.date)
        if (reportIndex >= 0) {
          reports.splice(reportIndex, 1)
        }
      }

      updateChart()
      ElMessage.success('Đã xóa thành công')
    })
    .catch(() => {})
}

const exportData = () => {
  const data = JSON.stringify(reports, null, 2)
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `work-reports-${new Date().toISOString().split('T')[0]}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
  ElMessage.success('Đã xuất báo cáo thành công')
}

const handleCurrentChange = (val) => {
  currentPage.value = val
}

const handleDateRangeChange = () => {
  updateChart()
  currentPage.value = 1
}

// Chart functions
const initChart = () => {
  if (chartContainer.value) {
    chart = echarts.init(chartContainer.value)
    updateChart()

    window.addEventListener('resize', () => {
      chart?.resize()
    })
  }
}

const updateChart = () => {
  if (!chart) return

  const option = {
    animation: false,
    tooltip: {
      trigger: 'item',
      formatter: '{a} <br/>{b}: {c}h ({d}%)',
    },
    series: [
      {
        name: 'Thời gian làm việc',
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        label: {
          show: false,
          position: 'center',
        },
        emphasis: {
          label: {
            show: true,
            fontSize: '12',
            fontWeight: 'bold',
          },
        },
        labelLine: {
          show: false,
        },
        data: projectStats.value.map((stat) => ({
          value: stat.totalHours,
          name: stat.name,
          itemStyle: {
            color: stat.color,
          },
        })),
      },
    ],
  }

  chart.setOption(option)
}

onMounted(() => {
  nextTick(() => {
    initChart()
  })
})
</script>
